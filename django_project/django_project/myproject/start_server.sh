# Start the server with gunicorn
cd "$(dirname "$0")"
"/Users/rohithpandi29gmail.com/Downloads/3rd/.venv/bin/gunicorn" --bind 127.0.0.1:8000 myproject.wsgi
