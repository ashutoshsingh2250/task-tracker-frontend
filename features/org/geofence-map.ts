import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './geofence-map.css';

type Point = { lat: number; lng: number };

export function mountMap(host: HTMLElement, labels: { pin: string; zoomIn: string; zoomOut: string },
  select: (point: Point) => void, unavailable: (value: boolean) => void) {
  const map = L.map(host, { zoomControl: false, scrollWheelZoom: false, maxZoom: 19, minZoom: 2, zoomAnimation: false });
  map.attributionControl.setPrefix(false);
  L.control.zoom({ zoomInTitle: labels.zoomIn, zoomOutTitle: labels.zoomOut }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, referrerPolicy: 'strict-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).on('tileerror', () => unavailable(true)).on('tileload', () => unavailable(false)).addTo(map);

  const pin = L.marker([0, 0], {
    title: labels.pin, draggable: true, autoPan: true,
    icon: L.divIcon({ className: 'geofence-pin', iconSize: [44, 44], iconAnchor: [22, 40] }),
  });
  const fence = L.circle([0, 0], { color: 'var(--signal)', fillOpacity: 0.16, weight: 2, interactive: false });
  map.on('click', event => select(event.latlng.wrap()));
  pin.on('drag', () => fence.setLatLng(pin.getLatLng()));
  pin.on('dragend', () => select(pin.getLatLng().wrap()));
  const observer = new ResizeObserver(() => map.invalidateSize({ pan: true }));
  observer.observe(host);
  let initialized = false;
  let previousRadius = 0;
  return {
    update(point: Point | null, radius: number) {
      if (!point) {
        pin.remove();
        fence.remove();
        if (!initialized) map.setView([22, 79], 4);
      } else {
        const first = !map.hasLayer(pin);
        pin.setLatLng(point);
        fence.setLatLng(point);
        if (radius) fence.setRadius(radius);
        const options = { animate: false };
        if (radius && (first || previousRadius !== radius)) {
          map.fitBounds(L.latLng(point).toBounds(radius * 2), { ...options, padding: [32, 32], maxZoom: 19 });
        } else if (first) map.setView(point, 15, options);
        else if (!map.getBounds().contains(point)) map.panTo(point, options);
        if (radius) fence.addTo(map);
        else fence.remove();
        if (first) pin.addTo(map);
      }
      previousRadius = radius;
      initialized = true;
    },
    destroy() {
      observer.disconnect();
      map.remove();
    },
  };
}
