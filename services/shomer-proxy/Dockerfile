FROM mitmproxy/mitmproxy:11.0.2

WORKDIR /app
COPY filter_core.py shomer_addon.py /app/

EXPOSE 8080

# Zero-Log mode: --quiet & flow_detail=0 ensure zero URLs are ever written to stdout
ENTRYPOINT ["mitmdump", "--listen-port", "8080", "--quiet", "--set", "flow_detail=0", "-s", "/app/shomer_addon.py"]
