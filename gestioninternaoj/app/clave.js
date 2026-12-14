/* Genera el código PBKDF2 de la contraseña del panel en el navegador (api/lib/sesion.js lo verifica). */
(function () {
  'use strict';
  var f = document.getElementById('f'), e = document.getElementById('e');
  var b64 = function (buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); };
  f.addEventListener('submit', function (ev) {
    ev.preventDefault(); e.hidden = true;
    var a = f.a.value.normalize('NFC'), b = f.b.value.normalize('NFC');
    if (a !== b) { e.textContent = 'Las contraseñas no coinciden.'; e.hidden = false; return; }
    if (a.length < 12) { e.textContent = 'Use al menos 12 caracteres.'; e.hidden = false; return; }
    if (!window.crypto || !crypto.subtle) { e.textContent = 'Este navegador no puede generar el código. Use Chrome, Edge o Safari actualizados.'; e.hidden = false; return; }
    var it = 600000, salt = crypto.getRandomValues(new Uint8Array(16));
    f.querySelector('button').disabled = true;
    crypto.subtle.importKey('raw', new TextEncoder().encode(a), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: it }, k, 256); })
      .then(function (bits) {
        document.getElementById('code').value = 'pbkdf2$' + it + '$' + b64(salt) + '$' + b64(bits);
        document.getElementById('out').hidden = false; f.reset(); f.querySelector('button').disabled = false;
      }).catch(function () { e.textContent = 'No se pudo generar el código.'; e.hidden = false; f.querySelector('button').disabled = false; });
  });
  document.getElementById('copy').addEventListener('click', function () {
    var t = document.getElementById('code'); t.select();
    (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function () { this.textContent = 'Copiado'; }.bind(this)).catch(function () { document.execCommand('copy'); });
  });
})();
