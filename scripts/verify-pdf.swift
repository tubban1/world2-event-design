import Foundation
import PDFKit
let root = URL(fileURLWithPath: "acceptance/29/pdf")
let files = try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil).filter{$0.pathExtension == "pdf"}.sorted{$0.lastPathComponent < $1.lastPathComponent}
guard files.count == 10 else {fatalError("Expected 10 PDF files")}
let widths:[Double] = [200,300,420,600,800], heights:[Double] = [100,200,297,400,600]
for (i,url) in files.enumerated() {
 guard let doc = PDFDocument(url:url), doc.pageCount == 1, let page=doc.page(at:0) else { fatalError("Cannot open "+url.path) }
 let t=page.bounds(for:.trimBox), b=page.bounds(for:.bleedBox)
 let mm = 25.4/72.0
 guard abs(Double(t.width)*mm-widths[i%5]) < 0.02, abs(Double(t.height)*mm-heights[i%5]) < 0.02,
       abs(Double(b.width-t.width)*mm-6) < 0.02, abs(Double(b.height-t.height)*mm-6) < 0.02 else { fatalError("Wrong boxes "+url.path) }
 print(url.lastPathComponent+" PASS")
}
guard let d=PDFDocument(url:URL(fileURLWithPath:"acceptance/29/raster-test.pdf")),d.pageCount==1, d.page(at:0) != nil else {fatalError("Raster PDF cannot open")}
print("Raster PDF opened successfully")
