#!/bin/bash
# Double-click this file on the Mac. Then open the address it shows in Safari on the iPad.
cd "$(dirname "$0")"
IP=$(ipconfig getifaddr en0 || ipconfig getifaddr en1)
echo ""
echo "  Little Learners is running!"
echo "  On the iPad (same Wi-Fi), open Safari and go to:"
echo ""
echo "      http://$IP:8000"
echo ""
echo "  Keep this window open while she plays. Close it to stop."
echo ""
python3 -m http.server 8000
