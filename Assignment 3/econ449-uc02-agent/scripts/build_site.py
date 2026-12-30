"""Phase 3 build: phase 2 template + chat panel/test page -> index.html, with the phase 2 data embedded.
Usage: python3 scripts/build_site.py <phase2 template.html> <phase2 dashboard.html> tests/test_questions.json index.html
The data block is taken from the submitted phase 2 dashboard so the page shows exactly the phase 2 numbers."""
import re, subprocess, sys, os
tpl, p2html, tests, out = sys.argv[1:5]
tmp = out + ".tpl"
subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "patch_phase3.py"), tpl, tests, tmp], check=True)
data = re.search(r'<script type="application/json" id="data">(.*?)</script>', open(p2html, encoding="utf-8").read(), re.S).group(1)
t = open(tmp, encoding="utf-8").read(); os.remove(tmp)
assert t.count("__DATA__") == 1
open(out, "w", encoding="utf-8").write(t.replace("__DATA__", data))
print(f"{out} ({os.path.getsize(out)/1e6:.2f} MB)")
