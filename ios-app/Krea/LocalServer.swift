import Foundation
import Network

/// Servidor HTTP local mínimo (solo 127.0.0.1) que sirve la carpeta www incluida en el bundle.
/// Se usa para que Krea tenga un origen local seguro (IndexedDB/localStorage/Service Worker).
final class LocalServer {
    static let shared = LocalServer()

    private var listener: NWListener?
    private let queue = DispatchQueue(label: "org.krea.server")
    private var webRoot: URL?
    private var onReady: ((UInt16?) -> Void)?
    private var attemptsLeft = 0
    private(set) var port: UInt16 = 41737

    func start(webRoot: URL, completion: @escaping (UInt16?) -> Void) {
        self.webRoot = webRoot
        self.onReady = completion
        self.attemptsLeft = 24
        tryListen(port: 41737)
    }

    private func tryListen(port: UInt16) {
        guard attemptsLeft > 0, let nwPort = NWEndpoint.Port(rawValue: port) else { finish(nil); return }
        attemptsLeft -= 1
        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            let l = try NWListener(using: params, on: nwPort)
            listener?.cancel()
            listener = l
            l.newConnectionHandler = { [weak self] conn in
                guard let self = self else { conn.cancel(); return }
                conn.start(queue: self.queue)
                self.receive(conn: conn, buffer: Data())
            }
            l.stateUpdateHandler = { [weak self] state in
                guard let self = self, self.listener === l else { return }
                switch state {
                case .ready:
                    self.port = port
                    self.finish(port)
                case .failed:
                    self.tryListen(port: port + 1)
                default:
                    break
                }
            }
            l.start(queue: queue)
        } catch {
            tryListen(port: port + 1)
        }
    }

    private func finish(_ p: UInt16?) {
        let cb = onReady
        onReady = nil
        if let cb = cb { DispatchQueue.main.async { cb(p) } }
    }

    private func receive(conn: NWConnection, buffer: Data) {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else { conn.cancel(); return }
            var buf = buffer
            if let d = data { buf.append(d) }
            if let range = buf.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = buf.subdata(in: 0..<range.lowerBound)
                let head = String(data: headerData, encoding: .utf8) ?? ""
                self.respond(conn: conn, requestHead: head)
            } else if isComplete || error != nil || buf.count > 1_000_000 {
                conn.cancel()
            } else {
                self.receive(conn: conn, buffer: buf)
            }
        }
    }

    private func respond(conn: NWConnection, requestHead: String) {
        guard let root = webRoot else { conn.cancel(); return }
        let lines = requestHead.components(separatedBy: "\r\n")
        guard let first = lines.first else { conn.cancel(); return }
        let parts = first.split(separator: " ").map(String.init)
        guard parts.count >= 2 else { conn.cancel(); return }
        let method = parts[0].uppercased()
        guard method == "GET" || method == "HEAD" else {
            sendText(conn: conn, status: "405 Method Not Allowed", body: "Método no permitido")
            return
        }
        var raw = parts[1]
        if let q = raw.firstIndex(of: "?") { raw = String(raw[..<q]) }
        if let h = raw.firstIndex(of: "#") { raw = String(raw[..<h]) }
        let decoded = raw.removingPercentEncoding ?? raw
        var rel = decoded
        while rel.hasPrefix("/") { rel.removeFirst() }
        if rel.isEmpty { rel = "index.html" }
        if rel.hasSuffix("/") { rel += "index.html" }
        let segments = rel.split(separator: "/").map(String.init)
        if segments.contains("..") || rel.contains("\\") {
            sendText(conn: conn, status: "400 Bad Request", body: "Ruta inválida")
            return
        }
        let fileURL = root.appendingPathComponent(rel)
        let std = fileURL.standardizedFileURL.path
        let rootPath = root.standardizedFileURL.path
        guard std == rootPath || std.hasPrefix(rootPath + "/") else {
            sendText(conn: conn, status: "403 Forbidden", body: "Prohibido")
            return
        }
        guard let data = try? Data(contentsOf: fileURL), !data.isEmpty || FileManager.default.fileExists(atPath: fileURL.path) else {
            sendText(conn: conn, status: "404 Not Found", body: "No encontrado")
            return
        }
        let mime = LocalServer.mimeType(for: fileURL.pathExtension.lowercased())
        let headStr = "HTTP/1.1 200 OK\r\nContent-Type: \(mime)\r\nContent-Length: \(data.count)\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n"
        var out = Data(headStr.utf8)
        if method == "GET" { out.append(data) }
        conn.send(content: out, completion: .contentProcessed { _ in conn.cancel() })
    }

    private func sendText(conn: NWConnection, status: String, body: String) {
        let b = Data(body.utf8)
        let head = "HTTP/1.1 \(status)\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: \(b.count)\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8); out.append(b)
        conn.send(content: out, completion: .contentProcessed { _ in conn.cancel() })
    }

    private static func mimeType(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "icc", "icm": return "application/vnd.iccprofile"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
