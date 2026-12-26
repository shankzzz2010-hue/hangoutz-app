/** The map page's own code. Constant on purpose: see the note inside, and `mapHtml.ts`. */
export const MAP_JS = `
(function(){
  // Everything that varies comes from this data block, so the script itself never changes and the
  // site's Content Security Policy can allow it by its hash (scripts/web-headers.mjs).
  var CFG = JSON.parse(document.getElementById('cfg').textContent);
  var sg = L.latLngBounds([1.144, 103.585], [1.494, 104.1]);
  var map = L.map('map', {zoomControl:true, attributionControl:true, maxBounds:sg,
    maxBoundsViscosity:1, minZoom:11, maxZoom:19}).setView(CFG.center, 13);
  map.zoomControl.setPosition('topright');

  // Basemap: planning areas, in a pane under the tiles.
  map.createPane('base'); map.getPane('base').style.zIndex = 150;
  map.createPane('names'); map.getPane('names').style.zIndex = 160;
  map.getPane('names').style.pointerEvents = 'none';
  var AREAS = CFG.areas;
  AREAS.forEach(function(a){
    var rings = a[1].map(function(r){ return r.split(' ').map(function(pt){
      var c = pt.split(','); return [+c[1], +c[0]]; }); });
    L.polygon(rings, {pane:'base', color:CFG.edge, weight:1, fillColor:CFG.land, fillOpacity:1,
      interactive:false}).addTo(map);
    var b = L.polygon(rings[0]).getBounds().getCenter();
    L.marker(b, {pane:'names', interactive:false, keyboard:false,
      icon: L.divIcon({className:'', iconSize:[0,0], html:'<div class="area">'+a[0]+'</div>'})}).addTo(map);
  });
  function zoomClass(){ document.body.classList.toggle('z12', map.getZoom() >= 12); }
  map.on('zoomend', zoomClass); zoomClass();
  map.attributionControl.addAttribution(CFG.attribution);

  if (CFG.tiles) L.tileLayer('https://www.onemap.gov.sg/maps/tiles/' + CFG.style + '/{z}/{x}/{y}.png', {
    detectRetina:true, maxZoom:19, minZoom:11,
    attribution:'<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:16px;width:16px;" alt=""/>&nbsp;<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a>&nbsp;&copy;&nbsp;contributors&nbsp;&#124;&nbsp;<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>'
  }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>');

  var layer = L.layerGroup().addTo(map), me = null, markers = {};
  function send(m){
    var s = JSON.stringify(m);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage({source:'kaki-map', data:s}, '*');
  }
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function icon(pin, sel){
    var listing = pin.kind === 'listing';
    var num = pin.number != null;
    var cls = 'pin' + (sel ? ' sel' : '') + (num ? '' : listing ? ' listing' : pin.count ? '' : ' dot');
    var text = num ? pin.number : listing ? esc(pin.glyph || '') : (pin.count || '');
    return L.divIcon({className:'', iconSize:[28,28], iconAnchor:[14,14],
      html:'<div class="'+cls+'" role="button" aria-label="'+esc(pin.label)+'">'+text+'</div>'
        + (pin.tag ? '<div class="tag" aria-hidden="true">'+esc(pin.tag)+'</div>' : '')});
  }
  // Names go under their pin, above it or beside it, or are left out: never over another pin or name.
  function tidyTags(){
    var box = map.getContainer().getBoundingClientRect(), taken = [];
    var note = document.querySelector('.leaflet-control-attribution');
    if (note) taken.push(note.getBoundingClientRect());
    function hits(r){ return r.left < box.left + 2 || r.right > box.right - 2 || r.top < box.top + 2 ||
      r.bottom > box.bottom - 2 || taken.some(function(t){
        return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }); }
    document.querySelectorAll('.pin').forEach(function(p){ taken.push(p.getBoundingClientRect()); });
    if (CFG.corner) taken.push({left:box.right-150, right:box.right, top:box.top, bottom:box.top+56});
    document.querySelectorAll('.tag').forEach(function(t){
      var fits = ['tag', 'tag up', 'tag right', 'tag left'].some(function(c){
        t.className = c; return !hits(t.getBoundingClientRect()); });
      if (fits) taken.push(t.getBoundingClientRect()); else t.className = 'tag off';
    });
  }
  map.on('zoomend moveend resize', tidyTags);
  function handle(m){
    if (m.type === 'pins') {
      layer.clearLayers(); markers = {};
      m.pins.forEach(function(pin){
        var mk = L.marker([pin.lat, pin.lng], {icon: icon(pin, pin.id === m.selected),
          keyboard:true, title: pin.label, zIndexOffset: pin.id === m.selected ? 1000 : 0});
        mk.on('click', function(){ send({type:'pin', id: pin.id}); });
        mk.addTo(layer); markers[pin.id] = mk;
      });
      // Routes: only paths the routing service sent. Never a straight line between two pins.
      (m.lines || []).forEach(function(l){
        L.polyline(l.points, {color:'#fff', weight:l.dotted ? 6 : 8, opacity:.9, interactive:false}).addTo(layer);
        L.polyline(l.points, l.dotted
          ? {color:l.color, weight:4, dashArray:'1 8', lineCap:'round'}
          : {color:l.color, weight:5}).bindTooltip(esc(l.label), {sticky:true}).addTo(layer);
      });
      tidyTags();
    } else if (m.type === 'fit') {
      var pts = Object.keys(markers).map(function(k){ return markers[k].getLatLng(); });
      layer.eachLayer(function(l){ if (l.getLatLngs) pts = pts.concat(l.getLatLngs()); });
      // The full-screen map leaves room for the controls drawn over it; a small embedded one
      // (a directory or detail map) cannot spare that much.
      var full = map.getSize().y > 500;
      if (pts.length) map.fitBounds(L.latLngBounds(pts), {paddingTopLeft: full ? [24,170] : [24,24],
        paddingBottomRight: full ? [24,300] : [24,24], maxZoom:15, animate:false});
      tidyTags();
    } else if (m.type === 'focus') {
      map.flyTo([m.lat, m.lng], m.zoom || Math.max(map.getZoom(), 15), {duration:.6});
    } else if (m.type === 'drop') {
      dropping = !!m.on;
      map.getContainer().style.cursor = dropping ? 'crosshair' : '';
    } else if (m.type === 'me') {
      if (me) me.remove();
      me = L.marker([m.lat, m.lng], {icon: L.divIcon({className:'', html:'<div class="me"></div>', iconSize:[16,16], iconAnchor:[8,8]}), interactive:false}).addTo(map);
    }
  }
  // Dropping a pin: only when the app asked for it.
  var dropping = false;
  map.on('click', function(e){
    if (dropping) send({type:'drop', lat:e.latlng.lat, lng:e.latlng.lng});
  });
  window.__kaki = handle;
  window.addEventListener('message', function(e){
    if (e.data && e.data.source === 'kaki-host') handle(JSON.parse(e.data.data));
  });
  send({type:'ready'});
})();
`;
