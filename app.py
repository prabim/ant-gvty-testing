import os
import re
import time
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE = {
    "data": None,
    "last_updated": 0
}
CACHE_DURATION = 1800  # 30 minutes cache

def get_plain_text(html_content):
    """Convert HTML content into clean plain text for searching and Tweeting."""
    soup = BeautifulSoup(html_content, "html.parser")
    # Replace link tags with just their text or format them
    text = soup.get_text(separator=" ")
    # Clean up whitespace
    text = re.sub(r"\s+", " ", text)
    return text.strip()

def parse_release_notes_xml(xml_content):
    """Parse the Atom XML feed of BigQuery release notes."""
    try:
        # Atom feed uses a namespace
        root = ET.fromstring(xml_content)
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        
        entries = root.findall("atom:entry", ns)
        parsed_updates = []
        
        for entry_idx, entry in enumerate(entries):
            # Parse entry level details
            date_str = ""
            title_elem = entry.find("atom:title", ns)
            if title_elem is not None:
                date_str = title_elem.text.strip()
                
            updated_str = ""
            updated_elem = entry.find("atom:updated", ns)
            if updated_elem is not None:
                updated_str = updated_elem.text.strip()
                
            entry_id = ""
            id_elem = entry.find("atom:id", ns)
            if id_elem is not None:
                entry_id = id_elem.text.strip()
                
            url_str = ""
            link_elem = entry.find("atom:link[@rel='alternate']", ns)
            if link_elem is None:
                link_elem = entry.find("atom:link", ns)
            if link_elem is not None:
                url_str = link_elem.attrib.get("href", "")
                
            content_elem = entry.find("atom:content", ns)
            if content_elem is None or not content_elem.text:
                continue
                
            content_html = content_elem.text.strip()
            
            # Split the HTML content by h3 elements
            soup = BeautifulSoup(content_html, "html.parser")
            h3_elements = soup.find_all("h3")
            
            if not h3_elements:
                # Fallback if no h3 element is present
                plain_text = get_plain_text(content_html)
                parsed_updates.append({
                    "id": f"update_{entry_idx}_0",
                    "date": date_str,
                    "updated": updated_str,
                    "type": "General",
                    "content": content_html,
                    "plain_text": plain_text,
                    "url": url_str
                })
                continue
                
            for idx, h3 in enumerate(h3_elements):
                type_text = h3.get_text(strip=True)
                
                # Gather all siblings until the next h3
                sibling_content = []
                sibling = h3.next_sibling
                while sibling and sibling.name != "h3":
                    sibling_content.append(str(sibling))
                    sibling = sibling.next_sibling
                
                html_snippet = "".join(sibling_content).strip()
                plain_text = get_plain_text(html_snippet)
                
                # Create a unique ID for this specific update
                update_id = f"update_{entry_idx}_{idx}"
                
                # Extract type category (e.g. Feature, Issue, Announcement, Breaking, Change)
                # Keep it tidy
                category = type_text.capitalize()
                
                parsed_updates.append({
                    "id": update_id,
                    "date": date_str,
                    "updated": updated_str,
                    "type": category,
                    "content": html_snippet,
                    "plain_text": plain_text,
                    "url": url_str
                })
                
        return parsed_updates
    except Exception as e:
        print(f"Error parsing XML: {e}")
        raise e

def fetch_feed_data():
    """Fetch the feed from Google docs site."""
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    response = requests.get(FEED_URL, headers=headers, timeout=15)
    response.raise_for_status()
    return response.text

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def api_releases():
    force_refresh = request.args.get("refresh", "false").lower() == "true"
    current_time = time.time()
    
    # Check cache
    if not force_refresh and CACHE["data"] is not None and (current_time - CACHE["last_updated"] < CACHE_DURATION):
        return jsonify({
            "status": "success",
            "source": "cache",
            "last_updated": CACHE["last_updated"],
            "data": CACHE["data"]
        })
        
    try:
        xml_content = fetch_feed_data()
        updates = parse_release_notes_xml(xml_content)
        
        # Update cache
        CACHE["data"] = updates
        CACHE["last_updated"] = current_time
        
        return jsonify({
            "status": "success",
            "source": "live",
            "last_updated": current_time,
            "data": updates
        })
    except Exception as e:
        # Fallback to cache if available
        if CACHE["data"] is not None:
            return jsonify({
                "status": "warning",
                "message": f"Failed to fetch live feed: {str(e)}. Displaying cached data.",
                "source": "cache_fallback",
                "last_updated": CACHE["last_updated"],
                "data": CACHE["data"]
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch and parse release notes: {str(e)}"
        }), 500

if __name__ == "__main__":
    app.run(debug=True, port=5000)
