// Finds faces in PNGs with macOS's own Vision framework (nothing leaves the machine).
//   swift faces.swift a.png b.png …  → one JSON line per file: {"file": …, "faces": [[x, y, w, h], …]} in pixels, top-left origin
import Foundation
import ImageIO
import Vision

for file in CommandLine.arguments.dropFirst() {
    var faces: [[Double]] = []
    if let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil),
       let image = CGImageSourceCreateImageAtIndex(src, 0, nil) {
        let request = VNDetectFaceRectanglesRequest()
        do { try VNImageRequestHandler(cgImage: image).perform([request]) } catch {
            FileHandle.standardError.write("\(file): \(error)\n".data(using: .utf8)!)
            exit(1)
        }
        let w = Double(image.width), h = Double(image.height)
        faces = (request.results ?? []).filter { $0.confidence > 0.5 }.map {
            let b = $0.boundingBox
            return [b.minX * w, (1 - b.maxY) * h, b.width * w, b.height * h].map { $0.rounded() }
        }
    } else { FileHandle.standardError.write("\(file): not an image\n".data(using: .utf8)!); exit(1) }
    let line = try! JSONSerialization.data(withJSONObject: ["file": file, "faces": faces])
    print(String(data: line, encoding: .utf8)!)
}
