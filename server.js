"use strict";

/*
 * Servidor del sitio "Descubre el Caribe".
 * No usa dependencias: solo necesita Node.js 18 o superior.
 *
 *   - Sirve unicamente index.html, style.css, script.js y la carpeta assets/.
 *     El resto (server.js, progreso.md, data/, etc.) NO es accesible desde el navegador.
 *   - Soporta peticiones "Range" para que el video cargue rapido y se pueda adelantar.
 *   - API:  GET  /api/estado   -> estado del servidor (y si ya existe el video)
 *
 * Uso:  node server.js        (puerto 3000 por defecto)
 *       set PORT=3001 && node server.js   (otro puerto, en cmd de Windows)
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

const RAIZ = __dirname;
const PUERTO = parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ARCHIVO_VIDEO = path.join(RAIZ, "assets", "video", "promo.mp4");

const PUBLICOS = ["/index.html", "/style.css", "/script.js"];

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8"
};

const CABECERAS_SEGURIDAD = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data:; media-src 'self'; style-src 'self'; " +
    "script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
};

/* ---------- Respuestas auxiliares ---------- */

function responderJSON(res, codigo, objeto) {
  const cuerpo = JSON.stringify(objeto);
  res.writeHead(codigo, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(cuerpo),
    "Cache-Control": "no-store"
  });
  res.end(cuerpo);
}

function responderTexto(res, codigo, texto) {
  res.writeHead(codigo, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(texto)
  });
  res.end(texto);
}

function metodoNoPermitido(res, permitido) {
  res.setHeader("Allow", permitido);
  responderJSON(res, 405, { error: "Metodo no permitido" });
}

/* ---------- API ---------- */

function manejarApi(req, res, ruta) {
  if (ruta === "/api/estado") {
    if (req.method !== "GET") return metodoNoPermitido(res, "GET");
    return responderJSON(res, 200, {
      ok: true,
      video: fs.existsSync(ARCHIVO_VIDEO),
      hora: new Date().toISOString()
    });
  }

  responderJSON(res, 404, { error: "No encontrado" });
}

/* ---------- Archivos estaticos ---------- */

function resolverRuta(ruta) {
  let p;
  try {
    p = decodeURIComponent(ruta);
  } catch (e) {
    return null;
  }
  if (p.indexOf("\0") !== -1 || p.indexOf("\\") !== -1) return null;
  if (p === "/") p = "/index.html";

  const permitido = PUBLICOS.indexOf(p) !== -1 || p.indexOf("/assets/") === 0;
  if (!permitido) return null;

  const absoluta = path.normalize(path.join(RAIZ, p));
  if (absoluta.indexOf(RAIZ + path.sep) !== 0) return null; // evita salir de la carpeta
  return absoluta;
}

function enviarArchivo(req, res, absoluta) {
  fs.stat(absoluta, function (err, st) {
    if (err || !st.isFile()) return responderTexto(res, 404, "No encontrado");

    const ext = path.extname(absoluta).toLowerCase();
    const cabeceras = {
      "Content-Type": TIPOS[ext] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Last-Modified": st.mtime.toUTCString(),
      "Cache-Control": "no-cache" // el navegador revalida siempre: si cambias el video, se actualiza
    };

    const rango = req.headers.range;

    // 304: el navegador ya tiene la version actual
    const desde = req.headers["if-modified-since"];
    if (!rango && desde) {
      const t = Date.parse(desde);
      if (!isNaN(t) && Math.floor(st.mtimeMs / 1000) * 1000 <= t) {
        res.writeHead(304, cabeceras);
        return res.end();
      }
    }

    let codigo = 200;
    let inicio = 0;
    let fin = st.size - 1;

    if (rango) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rango);
      let valido = !!m && !(m[1] === "" && m[2] === "");
      if (valido) {
        if (m[1] === "") {
          const n = parseInt(m[2], 10);
          inicio = Math.max(st.size - n, 0);
          fin = st.size - 1;
        } else {
          inicio = parseInt(m[1], 10);
          fin = m[2] === "" ? st.size - 1 : Math.min(parseInt(m[2], 10), st.size - 1);
        }
        valido = inicio <= fin && inicio < st.size;
      }
      if (!valido) {
        res.writeHead(416, { "Content-Range": "bytes */" + st.size });
        return res.end();
      }
      codigo = 206;
      cabeceras["Content-Range"] = "bytes " + inicio + "-" + fin + "/" + st.size;
    }

    cabeceras["Content-Length"] = st.size === 0 ? 0 : fin - inicio + 1;
    res.writeHead(codigo, cabeceras);
    if (req.method === "HEAD" || st.size === 0) return res.end();

    const flujo = fs.createReadStream(absoluta, { start: inicio, end: fin });
    flujo.on("error", function () { res.destroy(); });
    res.on("close", function () { flujo.destroy(); });
    flujo.pipe(res);
  });
}

/* ---------- Servidor ---------- */

function manejar(req, res) {
  const ruta = req.url.split("?")[0].split("#")[0];

  if (ruta.indexOf("/api/") === 0) return manejarApi(req, res, ruta);

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return responderTexto(res, 405, "Metodo no permitido");
  }

  const absoluta = resolverRuta(ruta);
  if (!absoluta) return responderTexto(res, 404, "No encontrado");
  enviarArchivo(req, res, absoluta);
}

const servidor = http.createServer(function (req, res) {
  const inicio = Date.now();
  res.on("finish", function () {
    console.log(
      new Date().toLocaleTimeString("es") + "  " + req.method + " " + req.url +
      "  " + res.statusCode + "  " + (Date.now() - inicio) + "ms"
    );
  });

  Object.keys(CABECERAS_SEGURIDAD).forEach(function (k) {
    res.setHeader(k, CABECERAS_SEGURIDAD[k]);
  });

  try {
    manejar(req, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) responderTexto(res, 500, "Error interno");
    else res.destroy();
  }
});

servidor.on("error", function (e) {
  if (e.code === "EADDRINUSE") {
    console.error("El puerto " + PUERTO + " ya esta en uso. Cierra el otro servidor o usa otro puerto:");
    console.error("  set PORT=3001 && node server.js");
  } else {
    console.error(e);
  }
  process.exit(1);
});

servidor.listen(PUERTO, HOST, function () {
  console.log("");
  console.log("  Sitio 'Descubre el Caribe' en marcha");
  console.log("  En esta PC:      http://localhost:" + PUERTO);
  const redes = os.networkInterfaces();
  Object.keys(redes).forEach(function (nombre) {
    redes[nombre].forEach(function (i) {
      if ((i.family === "IPv4" || i.family === 4) && !i.internal) {
        console.log("  En la red local: http://" + i.address + ":" + PUERTO + "   (" + nombre + ")");
      }
    });
  });
  console.log("");
  console.log("  Para detenerlo pulsa Ctrl+C.");
  console.log("");
});
