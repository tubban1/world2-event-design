import Foundation
import PDFKit
let artifacts = ProcessInfo.processInfo.environment["EVENT_TEST_ARTIFACTS"] ?? "acceptance"
let root = URL(fileURLWithPath: artifacts + "/29/pdf")
let files = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil).filter{$0.pathExtension == "pdf"}.sorted{$0.lastPathComponent < $1.lastPathComponent}
guard files.count == 10 else {fatalError("Expected 10 PDF files")}
let widths:[Double] = [200,300,420,600,800], heights:[Double] = [100,200,297,400,600]
let materials = ["PVC", "Foam board", "Vinyl", "Paper", "Fabric"]
for (i,url) in files.enumerated() {
 guard let doc = PDFDocument(url:url), doc.pageCount == 1, let page=doc.page(at:0) else { fatalError("Cannot open "+url.path) }
 let t=page.bounds(for:.trimBox), b=page.bounds(for:.bleedBox)
 let mm = 25.4/72.0
 guard abs(Double(t.width)*mm-widths[i%5]) < 0.02, abs(Double(t.height)*mm-heights[i%5]) < 0.02,
       abs(Double(b.width-t.width)*mm-6) < 0.02, abs(Double(b.height-t.height)*mm-6) < 0.02,
       abs(Double(t.minX-b.minX)*mm-3) < 0.02, abs(Double(t.minY-b.minY)*mm-3) < 0.02,
       abs(Double(b.maxX-t.maxX)*mm-3) < 0.02, abs(Double(b.maxY-t.maxY)*mm-3) < 0.02 else { fatalError("Wrong boxes "+url.path) }
 let id = String(format:"PR-%02d",i+1)
 let source = try String(contentsOf:url,encoding:.ascii)
 guard url.lastPathComponent == id+".pdf", let text=page.string, text.contains(id), text.contains(materials[i%5]), text.contains("bleed 3 mm"), source.components(separatedBy:" l S").count-1 == 8 else { fatalError("Wrong labels or crop marks "+url.path) }
 print(url.lastPathComponent+" PASS (size, four-side bleed, filename, material and eight crop marks)")
}
guard let d=PDFDocument(url:URL(fileURLWithPath:artifacts + "/29/raster-test.pdf")),d.pageCount==1, d.page(at:0) != nil else {fatalError("Raster PDF cannot open")}
print("Raster PDF opened successfully")
