(() => {
  'use strict';
  const localFile = location.protocol === 'file:';
  const schemes = {'file:': 'Local file', 'https:': 'HTTPS', 'http:': 'HTTP'};
  document.getElementById('source').textContent = localFile ? 'Local preview' : location.host || 'Current document';
  document.getElementById('scheme').textContent = schemes[location.protocol] || location.protocol.replace(':', '');

  function refresh() {
    const navigation = window.performance?.getEntriesByType?.('navigation')[0];
    document.getElementById('protocol').textContent = localFile
      ? 'Read from disk'
      : navigation?.nextHopProtocol || 'Not reported by this browser';
    const end = navigation?.domContentLoadedEventEnd;
    const duration = end - (navigation?.startTime ?? 0);
    document.getElementById('elapsed').textContent = end > 0 && duration >= 0
      ? Math.round(duration) + ' ms'
      : 'Not reported yet';
  }
  refresh();
  window.addEventListener('load', refresh, {once: true});
  document.getElementById('visit-details').addEventListener('toggle', refresh);
})();
