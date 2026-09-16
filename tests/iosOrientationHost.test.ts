import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();

test("Capacitor host keeps landscape support and resynchronizes WebView after rotation", () => {
  const storyboard = fs.readFileSync(path.join(root, "ios/App/App/Base.lproj/Main.storyboard"), "utf8");
  const controller = fs.readFileSync(path.join(root, "ios/App/App/FinOKBridgeViewController.swift"), "utf8");
  const project = fs.readFileSync(path.join(root, "ios/App/App.xcodeproj/project.pbxproj"), "utf8");
  const plist = fs.readFileSync(path.join(root, "ios/App/App/Info.plist"), "utf8");
  assert.match(storyboard, /customClass="FinOKBridgeViewController"/);
  assert.match(controller, /override func viewWillTransition/);
  assert.match(controller, /coordinator\.animate\(alongsideTransition: nil, completion:/);
  assert.match(controller, /orientationchange/);
  assert.doesNotMatch(controller, /webView\.frame\s*=/);
  assert.match(project, /FinOKBridgeViewController\.swift in Sources/);
  assert.match(plist, /UIInterfaceOrientationLandscapeLeft/);
  assert.match(plist, /UIInterfaceOrientationLandscapeRight/);
});
