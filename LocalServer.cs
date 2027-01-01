using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;

public static class LeafServer {
    static TcpListener listener;
    static string directory;
    static long lastAccess;
    public static bool IsActive() {
        return DateTime.UtcNow.Ticks - Interlocked.Read(ref lastAccess) < TimeSpan.FromMinutes(5).Ticks;
    }
    public static void Start(string root, int port) {
        directory = Path.GetFullPath(root) + Path.DirectorySeparatorChar;
        listener = new TcpListener(IPAddress.Loopback, port);
        listener.Start();
        Interlocked.Exchange(ref lastAccess, DateTime.UtcNow.Ticks);
        ThreadPool.QueueUserWorkItem(delegate {
            while (true) {
                var client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(delegate { Serve(client); });
            }
        });
    }
    static void Serve(TcpClient client) {
        using (client) try {
            client.ReceiveTimeout = 4000;
            client.SendTimeout = 15000;
            using (var stream = client.GetStream())
            using (var reader = new StreamReader(stream, Encoding.ASCII, false, 1024, true)) {
                string first = reader.ReadLine();
                if (first == null) return;
                string[] parts = first.Split(' ');
                if (parts.Length != 3 || parts[0] != "GET") return;
                string header; string host = "";
                int count = 0;
                while (!String.IsNullOrEmpty(header = reader.ReadLine())) {
                    if (++count > 80) return;
                    if (header.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) host = header.Substring(5).Trim();
                }
                if (host != "127.0.0.1:38467") return;
                string route = Uri.UnescapeDataString(parts[1].Split('?')[0]).TrimStart('/');
                if (route.Length == 0) route = "index.html";
                if (route.Contains(":") || route.Contains("\\")) return;
                string path = Path.GetFullPath(Path.Combine(directory, route));
                if (!path.StartsWith(directory, StringComparison.OrdinalIgnoreCase) || !File.Exists(path)) {
                    Write(stream, "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); return;
                }
                string mime;
                switch(Path.GetExtension(path)) {
                    case ".html": mime="text/html; charset=utf-8"; break;
                    case ".js": case ".mjs": mime="text/javascript; charset=utf-8"; break;
                    case ".css": mime="text/css"; break;
                    case ".wasm": mime="application/wasm"; break;
                    case ".png": mime="image/png"; break;
                    default: mime="application/octet-stream"; break;
                }
                Interlocked.Exchange(ref lastAccess, DateTime.UtcNow.Ticks);
                using (var f=File.OpenRead(path)) {
                    Write(stream, "HTTP/1.1 200 OK\r\nContent-Type: "+mime+"\r\nContent-Length: "+f.Length+"\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n");
                    f.CopyTo(stream);
                }
            }
        } catch (Exception) { }
    }
    static void Write(Stream s, string text) {
        byte[] bytes = Encoding.ASCII.GetBytes(text);
        s.Write(bytes, 0, bytes.Length);
    }
}
