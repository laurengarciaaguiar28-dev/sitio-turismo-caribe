// Si el archivo de video no existe o no carga, se muestra un aviso en su lugar.
(function () {
  var video = document.getElementById("video-promo");
  var aviso = document.getElementById("aviso-video");
  if (!video || !aviso) return;

  var fuente = video.querySelector("source");

  function mostrarAviso() {
    aviso.hidden = false;
    video.style.visibility = "hidden";
  }

  // El evento "error" de <source> no sube al <video>, hay que escucharlo ahi.
  if (fuente) fuente.addEventListener("error", mostrarAviso);
  video.addEventListener("error", mostrarAviso);
})();
