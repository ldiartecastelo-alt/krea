/*
 * Krea para Windows · lanzador local ligero (Win32 + Edge/Chrome en modo app)
 * ---------------------------------------------------------------------------
 * - Sirve la app web incluida en .\www por HTTP en 127.0.0.1 (solo bucle local).
 * - Abre Microsoft Edge (o Chrome) en modo --app con un perfil propio para que
 *   Krea se comporte como aplicación de escritorio y conserve sus datos locales.
 * - Sin dependencias externas en tiempo de compilación salvo Win32/Winsock.
 */
#define WIN32_LEAN_AND_MEAN
#define _WIN32_WINNT 0x0601
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#define KREA_PORT_BASE 41737
#define KREA_MAX_PATH 2048
#define KREA_MAX_FILE (64u * 1024u * 1024u)

static volatile LONG g_run = 1;
static SOCKET g_listen = INVALID_SOCKET;
static int g_port = KREA_PORT_BASE;
static wchar_t g_root[KREA_MAX_PATH];
static wchar_t g_www[KREA_MAX_PATH];
static const unsigned char *g_pack = NULL;
static size_t g_packSize = 0;

static void app_dir_from_exe(void) {
    DWORD n = GetModuleFileNameW(NULL, g_root, KREA_MAX_PATH - 1);
    if (n == 0 || n >= KREA_MAX_PATH - 1) { g_root[0] = 0; return; }
    wchar_t *slash = wcsrchr(g_root, L'\\');
    if (!slash) slash = wcsrchr(g_root, L'/');
    if (slash) *slash = 0;
    _snwprintf(g_www, KREA_MAX_PATH - 1, L"%ls\\www", g_root);
    g_www[KREA_MAX_PATH - 1] = 0;
}

static int file_exists_w(const wchar_t *path) {
    DWORD a = GetFileAttributesW(path);
    return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}

static const char *mime_for_path(const wchar_t *path) {
    const wchar_t *dot = wcsrchr(path, L'.');
    if (!dot) return "application/octet-stream";
    if (_wcsicmp(dot, L".html") == 0 || _wcsicmp(dot, L".htm") == 0) return "text/html; charset=utf-8";
    if (_wcsicmp(dot, L".css") == 0) return "text/css; charset=utf-8";
    if (_wcsicmp(dot, L".js") == 0 || _wcsicmp(dot, L".mjs") == 0) return "text/javascript; charset=utf-8";
    if (_wcsicmp(dot, L".json") == 0) return "application/json; charset=utf-8";
    if (_wcsicmp(dot, L".webmanifest") == 0 || _wcsicmp(dot, L".manifest") == 0) return "application/manifest+json; charset=utf-8";
    if (_wcsicmp(dot, L".png") == 0) return "image/png";
    if (_wcsicmp(dot, L".jpg") == 0 || _wcsicmp(dot, L".jpeg") == 0) return "image/jpeg";
    if (_wcsicmp(dot, L".webp") == 0) return "image/webp";
    if (_wcsicmp(dot, L".gif") == 0) return "image/gif";
    if (_wcsicmp(dot, L".svg") == 0) return "image/svg+xml";
    if (_wcsicmp(dot, L".ico") == 0) return "image/x-icon";
    if (_wcsicmp(dot, L".icc") == 0 || _wcsicmp(dot, L".icm") == 0) return "application/vnd.iccprofile";
    if (_wcsicmp(dot, L".woff2") == 0) return "font/woff2";
    if (_wcsicmp(dot, L".woff") == 0) return "font/woff";
    if (_wcsicmp(dot, L".ttf") == 0) return "font/ttf";
    if (_wcsicmp(dot, L".mp3") == 0) return "audio/mpeg";
    if (_wcsicmp(dot, L".wav") == 0) return "audio/wav";
    if (_wcsicmp(dot, L".mp4") == 0) return "video/mp4";
    if (_wcsicmp(dot, L".webm") == 0) return "video/webm";
    if (_wcsicmp(dot, L".txt") == 0) return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

static int send_all(SOCKET s, const char *buf, size_t len) {
    size_t off = 0;
    while (off < len) {
        int n = send(s, buf + off, (int)((len - off) > 1u << 20 ? (1u << 20) : (len - off)), 0);
        if (n <= 0) return -1;
        off += (size_t)n;
    }
    return 0;
}

static void send_simple(SOCKET s, const char *status, const char *body) {
    char hdr[512];
    size_t blen = body ? strlen(body) : 0;
    int n = snprintf(hdr, sizeof(hdr),
        "HTTP/1.1 %s\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: %llu\r\n"
        "Cache-Control: no-store\r\nConnection: close\r\n\r\n",
        status, (unsigned long long)blen);
    if (n > 0) send_all(s, hdr, (size_t)n);
    if (body && blen) send_all(s, body, blen);
}

static int hexval(int c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

/* ---------- Paquete web embebido en Krea.exe (recurso RCDATA 101) ---------- */
static void load_pack(void) {
    HRSRC hr = FindResourceW(NULL, MAKEINTRESOURCEW(101), RT_RCDATA);
    if (!hr) return;
    HGLOBAL hg = LoadResource(NULL, hr);
    if (!hg) return;
    const unsigned char *p = (const unsigned char *)LockResource(hg);
    DWORD sz = SizeofResource(NULL, hr);
    if (p && sz > 16 && memcmp(p, "KREAPACK", 8) == 0) { g_pack = p; g_packSize = (size_t)sz; }
}

static int pack_find(const char *path, const unsigned char **outData, size_t *outLen) {
    if (!g_pack || g_packSize < 12) return 0;
    const unsigned char *p = g_pack + 8;
    const unsigned char *end = g_pack + g_packSize;
    if (p + 4 > end) return 0;
    uint32_t count = (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
    p += 4;
    for (uint32_t i = 0; i < count; i++) {
        if (p + 2 > end) return 0;
        uint16_t plen = (uint16_t)(p[0] | (p[1] << 8)); p += 2;
        if (p + plen + 4 > end) return 0;
        const char *name = (const char *)p; p += plen;
        uint32_t dlen = (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24); p += 4;
        if (p + dlen > end) return 0;
        if ((size_t)plen == strlen(path) && memcmp(name, path, plen) == 0) { *outData = p; *outLen = dlen; return 1; }
        p += dlen;
    }
    return 0;
}

static const char *mime_for_ascii(const char *path) {
    const char *dot = strrchr(path, '.');
    if (!dot) return "application/octet-stream";
    if (_stricmp(dot, ".html") == 0 || _stricmp(dot, ".htm") == 0) return "text/html; charset=utf-8";
    if (_stricmp(dot, ".css") == 0) return "text/css; charset=utf-8";
    if (_stricmp(dot, ".js") == 0 || _stricmp(dot, ".mjs") == 0) return "text/javascript; charset=utf-8";
    if (_stricmp(dot, ".json") == 0) return "application/json; charset=utf-8";
    if (_stricmp(dot, ".webmanifest") == 0 || _stricmp(dot, ".manifest") == 0) return "application/manifest+json; charset=utf-8";
    if (_stricmp(dot, ".png") == 0) return "image/png";
    if (_stricmp(dot, ".jpg") == 0 || _stricmp(dot, ".jpeg") == 0) return "image/jpeg";
    if (_stricmp(dot, ".webp") == 0) return "image/webp";
    if (_stricmp(dot, ".gif") == 0) return "image/gif";
    if (_stricmp(dot, ".svg") == 0) return "image/svg+xml";
    if (_stricmp(dot, ".ico") == 0) return "image/x-icon";
    if (_stricmp(dot, ".icc") == 0 || _stricmp(dot, ".icm") == 0) return "application/vnd.iccprofile";
    if (_stricmp(dot, ".woff2") == 0) return "font/woff2";
    if (_stricmp(dot, ".woff") == 0) return "font/woff";
    if (_stricmp(dot, ".ttf") == 0) return "font/ttf";
    if (_stricmp(dot, ".mp3") == 0) return "audio/mpeg";
    if (_stricmp(dot, ".wav") == 0) return "audio/wav";
    if (_stricmp(dot, ".mp4") == 0) return "video/mp4";
    if (_stricmp(dot, ".webm") == 0) return "video/webm";
    if (_stricmp(dot, ".txt") == 0) return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

static void send_pack_file(SOCKET c, const char *path, int isHead) {
    const unsigned char *data = NULL; size_t len = 0;
    if (!pack_find(path, &data, &len)) { send_simple(c, "404 Not Found", "No encontrado"); return; }
    char hdr[1024];
    int hn = snprintf(hdr, sizeof(hdr),
        "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %llu\r\n"
        "Cache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\n"
        "Cross-Origin-Opener-Policy: same-origin\r\nConnection: close\r\n\r\n",
        mime_for_ascii(path), (unsigned long long)len);
    if (hn > 0) send_all(c, hdr, (size_t)hn);
    if (!isHead && len) send_all(c, (const char *)data, len);
}

/* Decodifica %XX de la ruta URL y rechaza traversal o caracteres de control. */
static int decode_url_path(const char *in, char *out, size_t outsz) {
    size_t o = 0;
    for (size_t i = 0; in[i] && o + 1 < outsz; i++) {
        unsigned char c = (unsigned char)in[i];
        if (c == '?') break;
        if (c == '%' && in[i + 1] && in[i + 2]) {
            int a = hexval((unsigned char)in[i + 1]), b = hexval((unsigned char)in[i + 2]);
            if (a < 0 || b < 0) return 0;
            c = (unsigned char)((a << 4) | b);
            i += 2;
        }
        if (c == 0 || c < 0x20 || c == '\\') return 0;
        out[o++] = (char)c;
    }
    out[o] = 0;
    /* Rechazar segmentos ".." */
    const char *p = out;
    while (*p) {
        while (*p == '/') p++;
        const char *q = p;
        while (*q && *q != '/') q++;
        if ((q - p) == 2 && p[0] == '.' && p[1] == '.') return 0;
        p = q;
    }
    return 1;
}

static void serve_file(SOCKET c, const wchar_t *rel) {
    wchar_t full[KREA_MAX_PATH];
    _snwprintf(full, KREA_MAX_PATH - 1, L"%ls\\%ls", g_www, rel);
    full[KREA_MAX_PATH - 1] = 0;

    DWORD attr = GetFileAttributesW(full);
    if (attr == INVALID_FILE_ATTRIBUTES || (attr & FILE_ATTRIBUTE_DIRECTORY)) {
        send_simple(c, "404 Not Found", "No encontrado");
        return;
    }
    HANDLE h = CreateFileW(full, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                           NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
    if (h == INVALID_HANDLE_VALUE) { send_simple(c, "404 Not Found", "No encontrado"); return; }
    LARGE_INTEGER sz;
    if (!GetFileSizeEx(h, &sz) || sz.QuadPart < 0 || (unsigned long long)sz.QuadPart > KREA_MAX_FILE) {
        CloseHandle(h); send_simple(c, "413 Payload Too Large", "Archivo demasiado grande"); return;
    }
    size_t len = (size_t)sz.QuadPart;
    char *data = (char *)malloc(len ? len : 1);
    if (!data) { CloseHandle(h); send_simple(c, "500 Internal Server Error", "Memoria insuficiente"); return; }
    DWORD got = 0, total = 0;
    while (total < len && ReadFile(h, data + total, (DWORD)((len - total) > (1u << 20) ? (1u << 20) : (len - total)), &got, NULL) && got > 0) total += got;
    CloseHandle(h);
    if (total != len) { free(data); send_simple(c, "500 Internal Server Error", "Lectura incompleta"); return; }

    char hdr[1024];
    int hn = snprintf(hdr, sizeof(hdr),
        "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %llu\r\n"
        "Cache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\n"
        "Cross-Origin-Opener-Policy: same-origin\r\nConnection: close\r\n\r\n",
        mime_for_path(full), (unsigned long long)len);
    if (hn > 0) send_all(c, hdr, (size_t)hn);
    if (len) send_all(c, data, len);
    free(data);
}

static DWORD WINAPI conn_thread(LPVOID arg) {
    SOCKET c = (SOCKET)(uintptr_t)arg;
    char req[16384];
    int n = recv(c, req, sizeof(req) - 1, 0);
    if (n <= 0) { closesocket(c); return 0; }
    req[n] = 0;
    char method[16] = {0}, rawpath[1200] = {0};
    if (sscanf(req, "%15s %1199s", method, rawpath) != 2) { send_simple(c, "400 Bad Request", "Solicitud inválida"); closesocket(c); return 0; }
    int is_get = strcmp(method, "GET") == 0, is_head = strcmp(method, "HEAD") == 0;
    if (!is_get && !is_head) { send_simple(c, "405 Method Not Allowed", "Método no permitido"); closesocket(c); return 0; }

    char decoded[1200];
    if (!decode_url_path(rawpath, decoded, sizeof(decoded))) { send_simple(c, "400 Bad Request", "Ruta inválida"); closesocket(c); return 0; }
    if (decoded[0] != '/') { send_simple(c, "400 Bad Request", "Ruta inválida"); closesocket(c); return 0; }
    const char *relA = decoded;
    while (*relA == '/') relA++;
    if (*relA == 0) relA = "index.html";
    size_t rl = strlen(relA);
    char relSlash[1200];
    if (rl + 1 >= sizeof(relSlash)) { send_simple(c, "414 URI Too Long", "Ruta demasiado larga"); closesocket(c); return 0; }
    memcpy(relSlash, relA, rl + 1);
    if (relSlash[rl - 1] == '/') { if (rl + 10 >= sizeof(relSlash)) { closesocket(c); return 0; } strcat(relSlash, "index.html"); rl = strlen(relSlash); }

    /* 1) Archivo dentro del paquete embebido en Krea.exe (modo autónomo) */
    if (g_pack) {
        send_pack_file(c, relSlash, is_head);
        closesocket(c);
        return 0;
    }

    wchar_t relW[1200];
    int wn = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, relSlash, (int)rl, relW, 1199);
    if (wn <= 0) { send_simple(c, "400 Bad Request", "Ruta inválida"); closesocket(c); return 0; }
    relW[wn] = 0;
    for (int i = 0; relW[i]; i++) if (relW[i] == L'/') relW[i] = L'\\';

    /* Doble comprobación: el archivo resuelto debe quedar dentro de www */
    wchar_t full[KREA_MAX_PATH];
    _snwprintf(full, KREA_MAX_PATH - 1, L"%ls\\%ls", g_www, relW);
    full[KREA_MAX_PATH - 1] = 0;
    size_t rootLen = wcslen(g_www);
    if (_wcsnicmp(full, g_www, rootLen) != 0 || full[rootLen] != L'\\') {
        send_simple(c, "403 Forbidden", "Prohibido");
        closesocket(c);
        return 0;
    }

    if (is_head) {
        DWORD attr = GetFileAttributesW(full);
        if (attr == INVALID_FILE_ATTRIBUTES || (attr & FILE_ATTRIBUTE_DIRECTORY)) { send_simple(c, "404 Not Found", ""); }
        else {
            HANDLE h = CreateFileW(full, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
            LARGE_INTEGER sz = {0};
            if (h != INVALID_HANDLE_VALUE) { GetFileSizeEx(h, &sz); CloseHandle(h); }
            char hdr[512];
            int hn = snprintf(hdr, sizeof(hdr), "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %llu\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",
                              mime_for_path(full), (unsigned long long)(sz.QuadPart > 0 ? sz.QuadPart : 0));
            if (hn > 0) send_all(c, hdr, (size_t)hn);
        }
    } else {
        serve_file(c, relW);
    }
    closesocket(c);
    return 0;
}

static DWORD WINAPI server_thread(LPVOID arg) {
    (void)arg;
    while (g_run) {
        fd_set rfds;
        FD_ZERO(&rfds);
        FD_SET(g_listen, &rfds);
        struct timeval tv;
        tv.tv_sec = 0; tv.tv_usec = 200000;
        int r = select(0, &rfds, NULL, NULL, &tv);
        if (r > 0 && FD_ISSET(g_listen, &rfds)) {
            SOCKET c = accept(g_listen, NULL, NULL);
            if (c != INVALID_SOCKET) {
                HANDLE th = CreateThread(NULL, 0, conn_thread, (LPVOID)(uintptr_t)c, 0, NULL);
                if (th) CloseHandle(th); else closesocket(c);
            }
        }
    }
    return 0;
}

static SOCKET open_listener(int *outPort) {
    for (int p = KREA_PORT_BASE; p < KREA_PORT_BASE + 6; p++) {
        SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (s == INVALID_SOCKET) continue;
        int yes = 1;
        setsockopt(s, SOL_SOCKET, SO_REUSEADDR, (const char *)&yes, sizeof(yes));
        struct sockaddr_in a;
        ZeroMemory(&a, sizeof(a));
        a.sin_family = AF_INET;
        a.sin_port = htons((unsigned short)p);
        a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        if (bind(s, (struct sockaddr *)&a, sizeof(a)) == 0 && listen(s, SOMAXCONN) == 0) {
            *outPort = p;
            return s;
        }
        closesocket(s);
    }
    return INVALID_SOCKET;
}

static BOOL find_in_env(const wchar_t *env, const wchar_t *rel, wchar_t *out, DWORD outCch) {
    wchar_t base[KREA_MAX_PATH];
    DWORD n = GetEnvironmentVariableW(env, base, KREA_MAX_PATH);
    if (n == 0 || n >= KREA_MAX_PATH) return FALSE;
    _snwprintf(out, outCch - 1, L"%ls%ls", base, rel);
    out[outCch - 1] = 0;
    return file_exists_w(out);
}

static BOOL find_in_reg(const wchar_t *exeName, wchar_t *out, DWORD outCch) {
    HKEY roots[2] = { HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER };
    for (int i = 0; i < 2; i++) {
        wchar_t sub[512];
        _snwprintf(sub, 511, L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\%ls", exeName);
        HKEY k;
        if (RegOpenKeyExW(roots[i], sub, 0, KEY_READ, &k) == ERROR_SUCCESS) {
            wchar_t val[KREA_MAX_PATH];
            DWORD sz = sizeof(val), type = 0;
            if (RegQueryValueExW(k, NULL, NULL, &type, (LPBYTE)val, &sz) == ERROR_SUCCESS && type == REG_SZ) {
                val[KREA_MAX_PATH - 1] = 0;
                wchar_t *v = val;
                while (*v == L' ' || *v == L'"') v++;
                size_t vl = wcslen(v);
                while (vl && (v[vl - 1] == L'"' || v[vl - 1] == L' ')) v[--vl] = 0;
                if (file_exists_w(v)) {
                    wcsncpy(out, v, outCch - 1); out[outCch - 1] = 0;
                    RegCloseKey(k);
                    return TRUE;
                }
            }
            RegCloseKey(k);
        }
    }
    return FALSE;
}

static BOOL find_browser(wchar_t *out, DWORD outCch) {
    if (find_in_reg(L"msedge.exe", out, outCch)) return TRUE;
    static const wchar_t *edgeRels[] = {
        L"\\Microsoft\\Edge\\Application\\msedge.exe",
        L"\\Microsoft\\Edge Beta\\Application\\msedge.exe",
        L"\\Microsoft\\Edge Dev\\Application\\msedge.exe"
    };
    static const wchar_t *envs[] = { L"ProgramFiles(x86)", L"ProgramFiles", L"LocalAppData" };
    for (int e = 0; e < 3; e++) for (int r = 0; r < 3; r++) if (find_in_env(envs[e], edgeRels[r], out, outCch)) return TRUE;
    if (find_in_reg(L"chrome.exe", out, outCch)) return TRUE;
    static const wchar_t *chromeRels[] = {
        L"\\Google\\Chrome\\Application\\chrome.exe"
    };
    for (int e = 0; e < 3; e++) for (int r = 0; r < 1; r++) if (find_in_env(envs[e], chromeRels[r], out, outCch)) return TRUE;
    return FALSE;
}

static void make_profile_dir(wchar_t *out, DWORD outCch) {
    wchar_t base[KREA_MAX_PATH];
    DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", base, KREA_MAX_PATH);
    if (n == 0 || n >= KREA_MAX_PATH) { wcscpy(base, g_root); }
    _snwprintf(out, outCch - 1, L"%ls\\Krea\\PerfilNavegador", base);
    out[outCch - 1] = 0;
    SHCreateDirectoryExW(NULL, out, NULL);
}

static BOOL launch_app_window(const wchar_t *browser, int port, HANDLE *outProcess) {
    wchar_t profile[KREA_MAX_PATH];
    make_profile_dir(profile, KREA_MAX_PATH);
    wchar_t url[256];
    _snwprintf(url, 255, L"http://127.0.0.1:%d/index.html?render=2d&t=%llu", port, (unsigned long long)GetTickCount64());
    wchar_t cmd[4096];
    _snwprintf(cmd, 4095,
        L"\"%ls\" --app=%ls --user-data-dir=\"%ls\" --no-first-run --no-default-browser-check "
        L"--disable-background-mode --disable-features=Translate,msEdgeTranslate,msEdgeStartupBoost,msEdgeBackgroundMode "
        L"--window-size=1440,900",
        browser, url, profile);
    cmd[4095] = 0;
    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si)); ZeroMemory(&pi, sizeof(pi));
    si.cb = sizeof(si);
    si.dwFlags = STARTF_USESHOWWINDOW;
    si.wShowWindow = SW_SHOWNORMAL;
    if (!CreateProcessW(browser, cmd, NULL, NULL, FALSE, 0, NULL, g_root, &si, &pi)) return FALSE;
    if (outProcess) *outProcess = pi.hProcess; else CloseHandle(pi.hProcess);
    CloseHandle(pi.hThread);
    return TRUE;
}

int WINAPI wWinMain(HINSTANCE hInst, HINSTANCE hPrev, LPWSTR lpCmdLine, int nShowCmd) {
    (void)hInst; (void)hPrev; (void)lpCmdLine; (void)nShowCmd;
    app_dir_from_exe();
    wchar_t indexHtml[KREA_MAX_PATH];
    _snwprintf(indexHtml, KREA_MAX_PATH - 1, L"%ls\\index.html", g_www);
    indexHtml[KREA_MAX_PATH - 1] = 0;
    load_pack();
    if (!g_pack && !file_exists_w(indexHtml)) {
        MessageBoxW(NULL, L"No se encontraron los recursos web de Krea (paquete interno ausente y carpeta www no encontrada).", L"Krea", MB_OK | MB_ICONERROR);
        return 1;
    }

    HANDLE mutex = CreateMutexW(NULL, TRUE, L"Local\\KreaDesktopAppSingleInstance");
    BOOL already = (mutex != NULL && GetLastError() == ERROR_ALREADY_EXISTS);
    wchar_t browser[KREA_MAX_PATH];
    BOOL hasBrowser = find_browser(browser, KREA_MAX_PATH);
    if (already) {
        /* Otra ventana de Krea ya está abierta: reutiliza su servidor local */
        if (hasBrowser) launch_app_window(browser, KREA_PORT_BASE, NULL);
        else {
            wchar_t url[128];
            _snwprintf(url, 127, L"http://127.0.0.1:%d/index.html?render=2d&t=%llu", KREA_PORT_BASE, (unsigned long long)GetTickCount64());
            ShellExecuteW(NULL, L"open", url, NULL, NULL, SW_SHOWNORMAL);
        }
        if (mutex) CloseHandle(mutex);
        return 0;
    }

    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        MessageBoxW(NULL, L"No se pudo iniciar el servidor local (Winsock).", L"Krea", MB_OK | MB_ICONERROR);
        if (mutex) CloseHandle(mutex);
        return 1;
    }
    g_listen = open_listener(&g_port);
    if (g_listen == INVALID_SOCKET) {
        MessageBoxW(NULL, L"No se pudo abrir un puerto local para Krea (41737–41742 ocupados).\nCierra otras ventanas de Krea e inténtalo de nuevo.", L"Krea", MB_OK | MB_ICONERROR);
        WSACleanup();
        if (mutex) CloseHandle(mutex);
        return 1;
    }
    g_run = 1;
    HANDLE sth = CreateThread(NULL, 0, server_thread, NULL, 0, NULL);
    if (!sth) {
        closesocket(g_listen); WSACleanup();
        if (mutex) CloseHandle(mutex);
        MessageBoxW(NULL, L"No se pudo iniciar el hilo del servidor local.", L"Krea", MB_OK | MB_ICONERROR);
        return 1;
    }
    Sleep(60);

    wchar_t noBrowser[8];
    if (GetEnvironmentVariableW(L"KREA_NO_BROWSER", noBrowser, 8) > 0) {
        /* Modo de prueba: solo servidor local hasta que se cierre el proceso */
        while (g_run) Sleep(250);
    } else if (hasBrowser) {
        HANDLE proc = NULL;
        if (launch_app_window(browser, g_port, &proc)) {
            if (proc) { WaitForSingleObject(proc, INFINITE); CloseHandle(proc); }
        } else {
            wchar_t url[256];
            _snwprintf(url, 255, L"http://127.0.0.1:%d/index.html?render=2d&t=%llu", g_port, (unsigned long long)GetTickCount64());
            ShellExecuteW(NULL, L"open", url, NULL, NULL, SW_SHOWNORMAL);
            MessageBoxW(NULL, L"No se pudo abrir el navegador automáticamente. Krea se abrió en tu navegador predeterminado.\nPulsa Aceptar cuando termines de dibujar para cerrar Krea.", L"Krea", MB_OK | MB_ICONINFORMATION);
        }
    } else {
        wchar_t url[256];
        _snwprintf(url, 255, L"http://127.0.0.1:%d/index.html?render=2d&t=%llu", g_port, (unsigned long long)GetTickCount64());
        ShellExecuteW(NULL, L"open", url, NULL, NULL, SW_SHOWNORMAL);
        MessageBoxW(NULL, L"Krea se abrió en tu navegador predeterminado.\nPara la ventana tipo aplicación se recomienda Microsoft Edge (incluido en Windows 10/11).\nPulsa Aceptar cuando termines de dibujar para cerrar Krea.", L"Krea", MB_OK | MB_ICONINFORMATION);
    }

    g_run = 0;
    if (g_listen != INVALID_SOCKET) { closesocket(g_listen); g_listen = INVALID_SOCKET; }
    WaitForSingleObject(sth, 1500);
    CloseHandle(sth);
    WSACleanup();
    if (mutex) { ReleaseMutex(mutex); CloseHandle(mutex); }
    return 0;
}
