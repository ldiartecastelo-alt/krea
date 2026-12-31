import SwiftUI

@main
struct KreaApp: App {
    @State private var url: URL?
    @State private var failed = false

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 0.13, green: 0.23, blue: 0.36).ignoresSafeArea()
                if let url = url {
                    WebView(url: url).ignoresSafeArea()
                } else if failed {
                    VStack(spacing: 12) {
                        Text("No se pudo iniciar Krea").font(.headline).foregroundColor(.white)
                        Text("Faltan los recursos web (www) dentro de la app.").font(.footnote).foregroundColor(.white.opacity(0.8))
                    }.padding()
                } else {
                    VStack(spacing: 14) {
                        ProgressView().tint(.white)
                        Text("Cargando Krea…").foregroundColor(.white)
                    }
                }
            }
            .preferredColorScheme(.dark)
            .onAppear(perform: start)
        }
    }

    private func start() {
        if url != nil || failed { return }
        guard let root = Bundle.main.url(forResource: "www", withExtension: nil) else { failed = true; return }
        LocalServer.shared.start(webRoot: root) { port in
            if let port = port, let u = URL(string: "http://127.0.0.1:\(port)/index.html") {
                self.url = u
            } else {
                self.failed = true
            }
        }
    }
}
