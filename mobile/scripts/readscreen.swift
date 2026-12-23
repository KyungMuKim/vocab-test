import Vision
import AppKit
// 실행 화면에서 글자를 읽어 앱이 제대로 떴는지 확인
let img = NSImage(contentsOfFile: CommandLine.arguments[1])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let r = VNRecognizeTextRequest(); r.recognitionLanguages = ["ko-KR", "en-US"]; r.recognitionLevel = .accurate
try VNImageRequestHandler(cgImage: img).perform([r])
let t = (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }
print("::notice::SCREEN", t.joined(separator: " | "))
if !t.joined().contains("비밀번호") { exit(1) }
