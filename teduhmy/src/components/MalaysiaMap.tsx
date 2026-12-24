import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { CATEGORY_SHORT, categoryMarkerHex, ipuMarkerHex } from '../lib/labels';
import type { APIStationSnapshot, CoolingSpot, IncidentReport } from '../types';

interface MalaysiaMapProps {
  stations: APIStationSnapshot[];
  coolingSpots: CoolingSpot[];
  reports: IncidentReport[];
  selectedDistrict: string;
  showStations: boolean;
  showCooling: boolean;
  heightClass?: string;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  onSelectReport?: (reportId: string) => void;
}

const DISTRICT_CENTERS: Record<string, { lat: number; lng: number; zoom: number }> = {
  all: { lat: 3.15, lng: 101.72, zoom: 7 },
  'Petaling Jaya': { lat: 3.1065, lng: 101.644, zoom: 13 },
  Cheras: { lat: 3.092, lng: 101.729, zoom: 13 },
  Nilai: { lat: 2.82, lng: 101.803, zoom: 13 },
  Seremban: { lat: 2.721, lng: 101.943, zoom: 13 },
  Penang: { lat: 5.415, lng: 100.34, zoom: 12 },
  'Johor Bahru': { lat: 1.489, lng: 103.747, zoom: 13 },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function MalaysiaMap({
  stations,
  coolingSpots,
  reports,
  selectedDistrict,
  showStations,
  showCooling,
  heightClass = 'h-[480px]',
  pickMode = false,
  pickedCoords = null,
  onPickCoords,
  onSelectReport,
}: MalaysiaMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [3.15, 101.72],
      zoom: 7,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickMode || !onPickCoords) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onPickCoords(
        Math.round(e.latlng.lat * 10000) / 10000,
        Math.round(e.latlng.lng * 10000) / 10000
      );
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickMode, onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }

    if (pickMode && pickedCoords) {
      pickMarkerRef.current = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 9,
        fillColor: '#1B5E42',
        color: '#FFFFFF',
        weight: 3,
        opacity: 1,
        fillOpacity: 1,
      }).addTo(map);
      map.setView([pickedCoords.lat, pickedCoords.lng], Math.max(map.getZoom(), 13), {
        animate: true,
      });
    }
  }, [pickMode, pickedCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickMode) return;
    const center = DISTRICT_CENTERS[selectedDistrict] ?? DISTRICT_CENTERS.all;
    map.flyTo([center.lat, center.lng], center.zoom, { duration: 0.6 });
  }, [selectedDistrict, pickMode]);

  useEffect(() => {
    const layer = layerGroupRef.current;
    if (!layer) return;
    layer.clearLayers();

    // APIMS / IPU stations
    if (showStations) {
      for (const stn of stations) {
        const hex = ipuMarkerHex(stn.band);
        const icon = L.divIcon({
          className: 'teduh-ipu-marker',
          html: `<div style="background:${hex};color:#fff;font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:600;padding:3px 7px;border-radius:6px;border:2px solid #fff;box-shadow:0 2px 8px rgba(17,28,23,0.22);white-space:nowrap;">${stn.ipu}</div>`,
          iconSize: [36, 24],
          iconAnchor: [18, 12],
        });
        L.marker([stn.lat, stn.lng], { icon })
          .bindPopup(
            `<div style="min-width:190px">
              <div style="font-weight:600;font-size:13px;margin-bottom:2px">${escapeHtml(stn.name)} (${escapeHtml(stn.stationCode)})</div>
              <div style="font-size:12px;color:#4A5A52;margin-bottom:6px">${escapeHtml(stn.district)}, ${escapeHtml(stn.state)}</div>
              <div style="font-size:12px;line-height:1.6">
                <strong>IPU ${stn.ipu}</strong> · ${escapeHtml(stn.band)}<br/>
                PM2.5: ${stn.pm25} µg/m³<br/>
                Heat index: ${stn.heatIndexC}°C (${stn.tempC}°C / ${stn.humidityPct}% RH)
              </div>
            </div>`
          )
          .addTo(layer);
      }
    }

    // Cooling shelters & shaded corridors
    if (showCooling) {
      for (const spot of coolingSpots) {
        L.circleMarker([spot.lat, spot.lng], {
          radius: 6,
          fillColor: '#0F766E',
          color: '#FFFFFF',
          weight: 2,
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<div style="min-width:185px">
              <div style="font-weight:600;font-size:13px">${escapeHtml(spot.name)}</div>
              <div style="font-size:11px;color:#0F766E;margin:2px 0 4px">${escapeHtml(spot.shadeRating)}</div>
              <div style="font-size:12px;color:#4A5A52">${escapeHtml(spot.notes)}</div>
              <div style="font-size:11px;color:#6B7A72;margin-top:4px">Hours: ${escapeHtml(spot.operatingHours)}</div>
            </div>`
          )
          .addTo(layer);
      }
    }

    // Incident reports
    for (const rpt of reports) {
      const hex = categoryMarkerHex(rpt.category);
      const marker = L.circleMarker([rpt.lat, rpt.lng], {
        radius: 8,
        fillColor: hex,
        color: '#FFFFFF',
        weight: 2.5,
        fillOpacity: 0.95,
      }).bindPopup(
        `<div style="min-width:210px">
          <div style="font-size:11px;color:#4A5A52;margin-bottom:2px">${escapeHtml(CATEGORY_SHORT[rpt.category])} · ${escapeHtml(rpt.mukimTaman)}</div>
          <div style="font-weight:600;font-size:13px;margin-bottom:6px">${escapeHtml(rpt.title)}</div>
          <div style="font-size:12px;color:#4A5A52;margin-bottom:8px">${escapeHtml(rpt.description.slice(0, 110))}${rpt.description.length > 110 ? '…' : ''}</div>
          ${
            onSelectReport
              ? `<button data-report-id="${escapeHtml(rpt.id)}" class="teduh-open-report" style="background:#1B5E42;color:#fff;font-size:12px;font-weight:500;padding:5px 10px;border-radius:6px;border:none;cursor:pointer;">Open in Queue</button>`
              : ''
          }
        </div>`
      );
      if (onSelectReport) {
        marker.on('popupopen', (ev) => {
          const el = ev.popup.getElement();
          const btn = el?.querySelector('.teduh-open-report') as HTMLButtonElement | null;
          if (btn) {
            btn.onclick = () => onSelectReport(rpt.id);
          }
        });
      }
      marker.addTo(layer);
    }
  }, [stations, coolingSpots, reports, showStations, showCooling, onSelectReport]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-lg border border-[#E2E6E2] overflow-hidden ${heightClass}`}
      aria-label="Interactive Malaysia microclimate map"
    />
  );
}
