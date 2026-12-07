RAJ-URVARA AI - offline demonstration package (synthetic data only)

Open dashboard/index.html in Chrome, Edge or Safari (double-click works), or serve this folder:
  python3 -m http.server 8080      then open http://localhost:8080/dashboard/index.html
Everything runs in the browser from the files here; no network is needed.

What works offline: all role workspaces, FarmGraph (graph, evidence, search), scenarios, the guided 8-minute demo,
the EN/Hindi interface, the typed RAJ-NUTRI assistant, audit export and verification.
What needs a network: OpenStreetMap map tiles (the app says "tiles unavailable" honestly), the Oracle voice transcription
relay (/api/voice/*, hosted on the public deployment only), and the build/test stamp files when opened via file:// (harmless console notes).
Nothing here is connected to any government system. All data is synthetic.
