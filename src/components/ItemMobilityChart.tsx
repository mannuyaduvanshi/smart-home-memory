/**
 * Smart Home Memory - D3 Item Mobility & Movement Frequency Visualizer
 * Visualizes item movement frequency across different rooms to help users
 * pinpoint their most 'mobile' (nomad) items vs stationary items.
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { 
  Activity, 
  TrendingUp, 
  Compass, 
  Layers, 
  Clock, 
  Search, 
  Sparkles, 
  ArrowRight, 
  Info,
  Calendar,
  Grid,
  BarChart2,
  GitCommit
} from 'lucide-react';
import { useHome } from '../context/HomeContext';
import { Item, HistoryRecord } from '../types';

export interface MobilityStats {
  itemId: string;
  itemName: string;
  currentRoom: string;
  permanentRoom: string;
  isTemporary: boolean;
  totalMoves: number;
  distinctRoomsVisited: number;
  visitedRooms: string[];
  lastMovedAt: string | null;
  moveRouteSummary: string[];
  mobilityLevel: 'HIGH_MOBILITY' | 'MODERATE' | 'STATIONARY';
  historyRecords: HistoryRecord[];
}

export interface RoomTransition {
  fromRoom: string;
  toRoom: string;
  count: number;
  items: string[];
}

interface ItemMobilityChartProps {
  onSelectItem?: (itemId: string) => void;
  className?: string;
}

export const ItemMobilityChart: React.FC<ItemMobilityChartProps> = ({ 
  onSelectItem,
  className = ''
}) => {
  const { database, setSelectedItemId } = useHome();
  const [timeWindow, setTimeWindow] = useState<'7d' | '30d' | 'all'>('all');
  const [activeChartTab, setActiveChartTab] = useState<'ranking' | 'matrix' | 'swarm'>('ranking');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMobileItem, setSelectedMobileItem] = useState<MobilityStats | null>(null);

  const chartRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(600);

  // ResizeObserver for dynamic, responsive D3 width
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Filter history records by chosen time window
  const filteredHistory = useMemo(() => {
    if (!database?.history) return [];
    if (timeWindow === 'all') return database.history;

    const now = new Date().getTime();
    const days = timeWindow === '7d' ? 7 : 30;
    const cutoff = now - days * 24 * 60 * 60 * 1000;

    return database.history.filter(h => {
      const time = new Date(h.timestamp).getTime();
      return !isNaN(time) && time >= cutoff;
    });
  }, [database?.history, timeWindow]);

  // Compute item mobility statistics
  const mobilityData = useMemo<MobilityStats[]>(() => {
    const items = database?.items || [];
    const statsMap = new Map<string, MobilityStats>();

    // Initialize map from items database
    for (const item of items) {
      const permRoom = item.permanentLocationPath?.[0] || item.locationPath?.[0] || 'Unknown Room';
      const currRoom = item.locationPath?.[0] || 'Unknown Room';

      statsMap.set(item.id, {
        itemId: item.id,
        itemName: item.name,
        currentRoom: currRoom,
        permanentRoom: permRoom,
        isTemporary: !!item.isTemporary,
        totalMoves: 0,
        distinctRoomsVisited: 1,
        visitedRooms: [currRoom],
        lastMovedAt: item.lastMovedAt || null,
        moveRouteSummary: [],
        mobilityLevel: 'STATIONARY',
        historyRecords: []
      });
    }

    // Process movements from history
    for (const record of filteredHistory) {
      const isMoveEvent = ['MOVED', 'TEMPORARY_MOVE', 'RESTORED'].includes(record.changeType);
      if (!isMoveEvent) continue;

      let stat = statsMap.get(record.itemId);
      if (!stat) {
        // In case an item was deleted but history exists
        const fromR = record.oldLocationPath?.[0] || 'Unknown';
        const toR = record.newLocationPath?.[0] || 'Unknown';
        stat = {
          itemId: record.itemId,
          itemName: record.itemName,
          currentRoom: toR,
          permanentRoom: fromR,
          isTemporary: record.changeType === 'TEMPORARY_MOVE',
          totalMoves: 0,
          distinctRoomsVisited: 1,
          visitedRooms: [toR],
          lastMovedAt: record.timestamp,
          moveRouteSummary: [],
          mobilityLevel: 'STATIONARY',
          historyRecords: []
        };
        statsMap.set(record.itemId, stat);
      }

      stat.totalMoves += 1;
      stat.historyRecords.push(record);

      const oldR = record.oldLocationPath?.[0];
      const newR = record.newLocationPath?.[0];

      if (oldR && !stat.visitedRooms.includes(oldR)) {
        stat.visitedRooms.push(oldR);
      }
      if (newR && !stat.visitedRooms.includes(newR)) {
        stat.visitedRooms.push(newR);
      }

      if (oldR && newR && oldR !== newR) {
        stat.moveRouteSummary.push(`${oldR} → ${newR}`);
      }

      if (!stat.lastMovedAt || new Date(record.timestamp).getTime() > new Date(stat.lastMovedAt).getTime()) {
        stat.lastMovedAt = record.timestamp;
      }
    }

    // Assign distinct rooms count and mobility tiers
    const result = Array.from(statsMap.values()).map(s => {
      const distinctCount = s.visitedRooms.length;
      let level: MobilityStats['mobilityLevel'] = 'STATIONARY';
      if (s.totalMoves >= 3 || distinctCount >= 3) {
        level = 'HIGH_MOBILITY';
      } else if (s.totalMoves >= 1 || distinctCount >= 2 || s.isTemporary) {
        level = 'MODERATE';
      }

      return {
        ...s,
        distinctRoomsVisited: distinctCount,
        mobilityLevel: level
      };
    });

    // Sort by most moves descending
    result.sort((a, b) => b.totalMoves - a.totalMoves || b.distinctRoomsVisited - a.distinctRoomsVisited);
    return result;
  }, [database?.items, filteredHistory]);

  // Filtered dataset by search
  const filteredMobility = useMemo(() => {
    if (!searchQuery.trim()) return mobilityData;
    const q = searchQuery.toLowerCase();
    return mobilityData.filter(m => 
      m.itemName.toLowerCase().includes(q) ||
      m.currentRoom.toLowerCase().includes(q) ||
      m.visitedRooms.some(r => r.toLowerCase().includes(q))
    );
  }, [mobilityData, searchQuery]);

  // Compute room-to-room transitions
  const roomTransitions = useMemo<RoomTransition[]>(() => {
    const map = new Map<string, RoomTransition>();

    for (const record of filteredHistory) {
      if (!['MOVED', 'TEMPORARY_MOVE', 'RESTORED'].includes(record.changeType)) continue;
      const from = record.oldLocationPath?.[0];
      const to = record.newLocationPath?.[0];
      if (!from || !to || from === to) continue;

      const key = `${from}::${to}`;
      let trans = map.get(key);
      if (!trans) {
        trans = { fromRoom: from, toRoom: to, count: 0, items: [] };
        map.set(key, trans);
      }
      trans.count += 1;
      if (!trans.items.includes(record.itemName)) {
        trans.items.push(record.itemName);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredHistory]);

  // Extract all distinct room names for matrix
  const allRooms = useMemo(() => {
    const set = new Set<string>();
    if (database?.rooms) {
      for (const r of database.rooms) set.add(r.name);
    }
    for (const m of mobilityData) {
      for (const vr of m.visitedRooms) set.add(vr);
    }
    return Array.from(set).filter(Boolean);
  }, [database?.rooms, mobilityData]);

  // D3 Rendering Logic
  useEffect(() => {
    if (!chartRef.current || containerWidth <= 0) return;

    const svg = d3.select(chartRef.current);
    svg.selectAll('*').remove(); // Clear previous drawing

    // -------------------------------------------------------------
    // 1. RANKING BAR CHART (Top Mobile Items)
    // -------------------------------------------------------------
    if (activeChartTab === 'ranking') {
      const topItems = filteredMobility.slice(0, 10);
      if (topItems.length === 0) {
        svg.append('text')
          .attr('x', containerWidth / 2)
          .attr('y', 100)
          .attr('text-anchor', 'middle')
          .attr('fill', '#9ca3af')
          .attr('font-size', '14px')
          .text('No movement data recorded yet in this time frame.');
        return;
      }

      const margin = { top: 30, right: 30, bottom: 40, left: 130 };
      const width = containerWidth - margin.left - margin.right;
      const height = Math.max(260, topItems.length * 44);

      svg.attr('viewBox', `0 0 ${containerWidth} ${height + margin.top + margin.bottom}`);

      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      const maxMoves = Math.max(3, d3.max(topItems, d => d.totalMoves) || 1);

      const x = d3.scaleLinear()
        .domain([0, maxMoves])
        .range([0, width])
        .nice();

      const y = d3.scaleBand()
        .domain(topItems.map(d => d.itemName))
        .range([0, height])
        .padding(0.3);

      // Color scale based on mobility tier
      const colorScale = (d: MobilityStats) => {
        if (d.mobilityLevel === 'HIGH_MOBILITY') return '#E11D48'; // vibrant rose/red
        if (d.mobilityLevel === 'MODERATE') return '#D97706'; // amber
        return '#059669'; // emerald
      };

      // X Axis grid lines
      g.append('g')
        .attr('class', 'grid')
        .attr('transform', `translate(0,${height})`)
        .call(
          d3.axisBottom(x)
            .ticks(Math.min(maxMoves, 6))
            .tickSize(-height)
            .tickFormat(() => '')
        )
        .selectAll('line')
        .attr('stroke', '#e5e7eb')
        .attr('stroke-dasharray', '2,2');

      // X Axis labels
      g.append('g')
        .attr('transform', `translate(0,${height})`)
        .call(
          d3.axisBottom(x)
            .ticks(Math.min(maxMoves, 6))
            .tickFormat(d => `${d} moves`)
        )
        .selectAll('text')
        .attr('font-size', '11px')
        .attr('font-weight', '600')
        .attr('fill', '#6b7280');

      // Y Axis with Item Names
      const yAxis = g.append('g')
        .call(d3.axisLeft(y).tickSize(0))
        .selectAll('text')
        .attr('font-size', '12px')
        .attr('font-weight', '700')
        .attr('fill', '#1f2937')
        .style('cursor', 'pointer');

      yAxis.on('click', (_, d) => {
        const item = topItems.find(i => i.itemName === d);
        if (item) {
          setSelectedMobileItem(item);
          if (onSelectItem) onSelectItem(item.itemId);
        }
      });

      // Background Track bars
      g.selectAll('.bar-bg')
        .data(topItems)
        .enter()
        .append('rect')
        .attr('class', 'bar-bg')
        .attr('y', d => y(d.itemName) || 0)
        .attr('height', y.bandwidth())
        .attr('x', 0)
        .attr('width', width)
        .attr('rx', 6)
        .attr('fill', '#f3f4f6');

      // Gradient definitions
      const defs = svg.append('defs');
      topItems.forEach((d, i) => {
        const grad = defs.append('linearGradient')
          .attr('id', `bar-grad-${i}`)
          .attr('x1', '0%')
          .attr('y1', '0%')
          .attr('x2', '100%')
          .attr('y2', '0%');

        grad.append('stop')
          .attr('offset', '0%')
          .attr('stop-color', colorScale(d))
          .attr('stop-opacity', 0.85);

        grad.append('stop')
          .attr('offset', '100%')
          .attr('stop-color', colorScale(d))
          .attr('stop-opacity', 1);
      });

      // Animated Metric Bars
      const bars = g.selectAll('.bar')
        .data(topItems)
        .enter()
        .append('rect')
        .attr('class', 'bar')
        .attr('y', d => y(d.itemName) || 0)
        .attr('height', y.bandwidth())
        .attr('x', 0)
        .attr('width', 0) // start at 0 for transition
        .attr('rx', 6)
        .attr('fill', (_, i) => `url(#bar-grad-${i})`)
        .style('cursor', 'pointer')
        .on('click', (_, d) => {
          setSelectedMobileItem(d);
          if (onSelectItem) onSelectItem(d.itemId);
        });

      // Smooth bar entry transition
      bars.transition()
        .duration(600)
        .delay((_, i) => i * 40)
        .attr('width', d => Math.max(16, x(d.totalMoves)));

      // Value Badge Text (on top of or next to bars)
      g.selectAll('.bar-label')
        .data(topItems)
        .enter()
        .append('text')
        .attr('class', 'bar-label')
        .attr('y', d => (y(d.itemName) || 0) + y.bandwidth() / 2 + 4)
        .attr('x', d => x(d.totalMoves) + 8)
        .attr('font-size', '11px')
        .attr('font-weight', '800')
        .attr('fill', d => colorScale(d))
        .text(d => `${d.totalMoves} ${d.totalMoves === 1 ? 'move' : 'moves'} (${d.distinctRoomsVisited} ${d.distinctRoomsVisited === 1 ? 'room' : 'rooms'})`);

      // Visited rooms mini dots
      topItems.forEach(item => {
        const itemY = y(item.itemName) || 0;
        if (item.visitedRooms.length > 1) {
          const roomDotsG = g.append('g')
            .attr('transform', `translate(8, ${itemY + y.bandwidth() / 2})`);

          item.visitedRooms.slice(0, 4).forEach((_, rIdx) => {
            roomDotsG.append('circle')
              .attr('cx', rIdx * 8)
              .attr('cy', 0)
              .attr('r', 2.5)
              .attr('fill', '#ffffff')
              .attr('opacity', 0.9);
          });
        }
      });
    }

    // -------------------------------------------------------------
    // 2. ROOM-TO-ROOM TRANSITION MATRIX / HEATMAP
    // -------------------------------------------------------------
    else if (activeChartTab === 'matrix') {
      const activeRooms = allRooms.slice(0, 7); // keep matrix clean & square
      if (activeRooms.length === 0 || roomTransitions.length === 0) {
        svg.append('text')
          .attr('x', containerWidth / 2)
          .attr('y', 100)
          .attr('text-anchor', 'middle')
          .attr('fill', '#9ca3af')
          .attr('font-size', '14px')
          .text('No room-to-room transitions recorded yet.');
        return;
      }

      const margin = { top: 60, right: 30, bottom: 40, left: 90 };
      const size = Math.min(containerWidth - margin.left - margin.right, 380);
      const cellSize = size / activeRooms.length;

      svg.attr('viewBox', `0 0 ${containerWidth} ${size + margin.top + margin.bottom}`);

      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      // X Scale (Destination Room)
      const x = d3.scaleBand()
        .domain(activeRooms)
        .range([0, size])
        .padding(0.08);

      // Y Scale (Origin Room)
      const y = d3.scaleBand()
        .domain(activeRooms)
        .range([0, size])
        .padding(0.08);

      // Max count for color scale
      const maxCount = d3.max(roomTransitions, t => t.count) || 1;
      const colorScale = d3.scaleSequential(d3.interpolateBlues)
        .domain([0, maxCount]);

      // X Axis Top Header (To Room)
      g.append('g')
        .call(d3.axisTop(x).tickSize(0))
        .selectAll('text')
        .attr('transform', 'rotate(-30)')
        .attr('text-anchor', 'start')
        .attr('font-size', '11px')
        .attr('font-weight', '700')
        .attr('fill', '#374151')
        .attr('dx', '0.5em')
        .attr('dy', '-0.5em');

      // Y Axis Left (From Room)
      g.append('g')
        .call(d3.axisLeft(y).tickSize(0))
        .selectAll('text')
        .attr('font-size', '11px')
        .attr('font-weight', '700')
        .attr('fill', '#374151');

      // Title indicators
      svg.append('text')
        .attr('x', margin.left + size / 2)
        .attr('y', 18)
        .attr('text-anchor', 'middle')
        .attr('font-size', '11px')
        .attr('font-weight', '800')
        .attr('fill', '#6b7280')
        .text('DESTINATION ROOM (TO) →');

      svg.append('text')
        .attr('x', -size / 2 - margin.top)
        .attr('y', 15)
        .attr('transform', 'rotate(-90)')
        .attr('text-anchor', 'middle')
        .attr('font-size', '11px')
        .attr('font-weight', '800')
        .attr('fill', '#6b7280')
        .text('ORIGIN ROOM (FROM) →');

      // Grid Matrix Cells
      activeRooms.forEach(fromR => {
        activeRooms.forEach(toR => {
          const match = roomTransitions.find(t => t.fromRoom === fromR && t.toRoom === toR);
          const count = match ? match.count : 0;
          const isSameRoom = fromR === toR;

          const cell = g.append('g')
            .attr('transform', `translate(${x(toR)}, ${y(fromR)})`);

          cell.append('rect')
            .attr('width', x.bandwidth())
            .attr('height', y.bandwidth())
            .attr('rx', 6)
            .attr('fill', isSameRoom ? '#f3f4f6' : count > 0 ? colorScale(count) : '#fafafa')
            .attr('stroke', isSameRoom ? '#e5e7eb' : count > 0 ? '#93c5fd' : '#f3f4f6')
            .attr('stroke-width', count > 0 ? 1.5 : 1)
            .style('cursor', count > 0 ? 'pointer' : 'default');

          if (isSameRoom) {
            cell.append('line')
              .attr('x1', 4)
              .attr('y1', 4)
              .attr('x2', x.bandwidth() - 4)
              .attr('y2', y.bandwidth() - 4)
              .attr('stroke', '#d1d5db')
              .attr('stroke-width', 1.5);
          } else if (count > 0) {
            cell.append('text')
              .attr('x', x.bandwidth() / 2)
              .attr('y', y.bandwidth() / 2 + 4)
              .attr('text-anchor', 'middle')
              .attr('font-size', '12px')
              .attr('font-weight', '900')
              .attr('fill', count > maxCount / 2 ? '#ffffff' : '#1e3a8a')
              .text(count);

            // Hover tooltip interaction
            cell.append('title')
              .text(`${fromR} → ${toR}: ${count} movements\nItems: ${match?.items.join(', ')}`);
          }
        });
      });
    }

    // -------------------------------------------------------------
    // 3. MOBILITY SWARM / SCATTER PLOT
    // -------------------------------------------------------------
    else if (activeChartTab === 'swarm') {
      const items = filteredMobility.filter(d => d.totalMoves > 0 || d.isTemporary);
      if (items.length === 0) {
        svg.append('text')
          .attr('x', containerWidth / 2)
          .attr('y', 100)
          .attr('text-anchor', 'middle')
          .attr('fill', '#9ca3af')
          .attr('font-size', '14px')
          .text('No active movers found in this period.');
        return;
      }

      const margin = { top: 30, right: 30, bottom: 50, left: 60 };
      const width = containerWidth - margin.left - margin.right;
      const height = 280;

      svg.attr('viewBox', `0 0 ${containerWidth} ${height + margin.top + margin.bottom}`);

      const g = svg.append('g')
        .attr('transform', `translate(${margin.left},${margin.top})`);

      const maxRooms = Math.max(4, d3.max(items, d => d.distinctRoomsVisited) || 1);
      const maxMoves = Math.max(4, d3.max(items, d => d.totalMoves) || 1);

      const x = d3.scaleLinear()
        .domain([1, maxRooms])
        .range([30, width - 30])
        .nice();

      const y = d3.scaleLinear()
        .domain([0, maxMoves])
        .range([height - 30, 20])
        .nice();

      const rScale = d3.scaleSqrt()
        .domain([0, maxMoves])
        .range([8, 24]);

      // X Axis (Rooms Visited)
      g.append('g')
        .attr('transform', `translate(0,${height})`)
        .call(d3.axisBottom(x).ticks(maxRooms).tickFormat(d => `${d} rooms`))
        .selectAll('text')
        .attr('font-size', '11px')
        .attr('font-weight', '700')
        .attr('fill', '#6b7280');

      // Y Axis (Total Moves)
      g.append('g')
        .call(d3.axisLeft(y).ticks(5).tickFormat(d => `${d} hops`))
        .selectAll('text')
        .attr('font-size', '11px')
        .attr('font-weight', '700')
        .attr('fill', '#6b7280');

      // Background guide zones
      g.append('rect')
        .attr('x', x(2.5))
        .attr('y', 0)
        .attr('width', width - x(2.5))
        .attr('height', y(maxMoves / 2))
        .attr('fill', '#fee2e2')
        .attr('opacity', 0.3)
        .attr('rx', 8);

      g.append('text')
        .attr('x', width - 8)
        .attr('y', 16)
        .attr('text-anchor', 'end')
        .attr('font-size', '10px')
        .attr('font-weight', '800')
        .attr('fill', '#e11d48')
        .text('🚀 HIGH MOBILITY NOMAD ZONE');

      // Node circles
      const nodes = g.selectAll('.node')
        .data(items)
        .enter()
        .append('g')
        .attr('class', 'node')
        .attr('transform', d => `translate(${x(d.distinctRoomsVisited)}, ${y(d.totalMoves)})`)
        .style('cursor', 'pointer')
        .on('click', (_, d) => {
          setSelectedMobileItem(d);
          if (onSelectItem) onSelectItem(d.itemId);
        });

      nodes.append('circle')
        .attr('r', 0)
        .attr('fill', d => d.mobilityLevel === 'HIGH_MOBILITY' ? '#e11d48' : d.mobilityLevel === 'MODERATE' ? '#f59e0b' : '#10b981')
        .attr('fill-opacity', 0.8)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 2)
        .transition()
        .duration(500)
        .attr('r', d => rScale(d.totalMoves));

      nodes.append('text')
        .attr('dy', d => rScale(d.totalMoves) + 12)
        .attr('text-anchor', 'middle')
        .attr('font-size', '10px')
        .attr('font-weight', '700')
        .attr('fill', '#1f2937')
        .text(d => d.itemName.length > 12 ? d.itemName.slice(0, 10) + '..' : d.itemName);
    }

  }, [activeChartTab, filteredMobility, roomTransitions, allRooms, containerWidth]);

  return (
    <div className={`bg-white dark:bg-[#15181E] border border-stone-200 dark:border-[#2D3342] rounded-3xl p-5 sm:p-6 shadow-sm space-y-6 ${className}`}>
      
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 dark:border-[#242A36] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-xs">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-white">
              Item Movement & Mobility Frequency
            </h3>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 font-medium">
            Interactive D3 visualization identifying household nomad items & inter-room movement flows.
          </p>
        </div>

        {/* Action Controls & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Time Window Tabs */}
          <div className="flex items-center bg-stone-100 dark:bg-[#1F2430] p-1 rounded-xl border border-stone-200 dark:border-[#2D3342]">
            <button
              onClick={() => setTimeWindow('7d')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                timeWindow === '7d'
                  ? 'bg-white dark:bg-[#2D3544] text-stone-900 dark:text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => setTimeWindow('30d')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                timeWindow === '30d'
                  ? 'bg-white dark:bg-[#2D3544] text-stone-900 dark:text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => setTimeWindow('all')}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                timeWindow === 'all'
                  ? 'bg-white dark:bg-[#2D3544] text-stone-900 dark:text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              All Time
            </button>
          </div>

          {/* D3 View Modes */}
          <div className="flex items-center bg-stone-100 dark:bg-[#1F2430] p-1 rounded-xl border border-stone-200 dark:border-[#2D3342]">
            <button
              onClick={() => setActiveChartTab('ranking')}
              title="Top Mobile Items Ranking"
              className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                activeChartTab === 'ranking'
                  ? 'bg-[#2D5A43] text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ranking</span>
            </button>
            <button
              onClick={() => setActiveChartTab('matrix')}
              title="Room Transition Flow Matrix"
              className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                activeChartTab === 'matrix'
                  ? 'bg-[#2D5A43] text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Room Flow</span>
            </button>
            <button
              onClick={() => setActiveChartTab('swarm')}
              title="Mobility Swarm Distribution"
              className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                activeChartTab === 'swarm'
                  ? 'bg-[#2D5A43] text-white shadow-2xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <GitCommit className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Swarm</span>
            </button>
          </div>

        </div>
      </div>

      {/* Main D3 Graphic Container */}
      <div ref={containerRef} className="w-full relative min-h-[300px] flex flex-col items-center justify-center">
        <svg 
          ref={chartRef} 
          className="w-full overflow-visible select-none"
          style={{ maxHeight: '450px' }}
        />
      </div>

      {/* Mobility Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center font-black text-sm shrink-0">
            {mobilityData.filter(d => d.mobilityLevel === 'HIGH_MOBILITY').length}
          </div>
          <div>
            <div className="text-xs font-extrabold text-rose-950 dark:text-rose-200 uppercase tracking-wider">Nomad Items</div>
            <div className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">Frequent wanderers (3+ hops)</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-sm shrink-0">
            {mobilityData.filter(d => d.mobilityLevel === 'MODERATE').length}
          </div>
          <div>
            <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200 uppercase tracking-wider">Occasional Movers</div>
            <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Relocated or in temp spot</div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-sm shrink-0">
            {mobilityData.filter(d => d.mobilityLevel === 'STATIONARY').length}
          </div>
          <div>
            <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200 uppercase tracking-wider">Stationary Anchors</div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">Stable at permanent spot</div>
          </div>
        </div>
      </div>

      {/* Selected Item Detail Drawer */}
      {selectedMobileItem && (
        <div className="p-4 bg-stone-50 dark:bg-[#1A1E27] border border-stone-200 dark:border-[#2D3342] rounded-2xl space-y-3 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-stone-200 dark:bg-[#2D3544] text-stone-800 dark:text-stone-200">
                {selectedMobileItem.mobilityLevel === 'HIGH_MOBILITY' ? '🚀 High Mobility' : '🔄 Moderate Mover'}
              </span>
              <h4 className="text-sm font-extrabold text-stone-900 dark:text-white">
                {selectedMobileItem.itemName}
              </h4>
            </div>
            <button
              onClick={() => setSelectedMobileItem(null)}
              className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-300 font-bold"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 bg-white dark:bg-[#12151B] rounded-xl border border-stone-200 dark:border-[#252C3A]">
              <span className="text-stone-400 block text-[10px] font-bold uppercase">Total Moves</span>
              <span className="text-sm font-black text-stone-900 dark:text-white">{selectedMobileItem.totalMoves}</span>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#12151B] rounded-xl border border-stone-200 dark:border-[#252C3A]">
              <span className="text-stone-400 block text-[10px] font-bold uppercase">Rooms Visited</span>
              <span className="text-sm font-black text-stone-900 dark:text-white">{selectedMobileItem.distinctRoomsVisited}</span>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#12151B] rounded-xl border border-stone-200 dark:border-[#252C3A]">
              <span className="text-stone-400 block text-[10px] font-bold uppercase">Current Room</span>
              <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 truncate block">{selectedMobileItem.currentRoom}</span>
            </div>
            <div className="p-2.5 bg-white dark:bg-[#12151B] rounded-xl border border-stone-200 dark:border-[#252C3A]">
              <span className="text-stone-400 block text-[10px] font-bold uppercase">Permanent Spot</span>
              <span className="text-sm font-black text-blue-600 dark:text-blue-400 truncate block">{selectedMobileItem.permanentRoom}</span>
            </div>
          </div>

          {selectedMobileItem.visitedRooms.length > 0 && (
            <div className="text-xs">
              <span className="text-stone-500 dark:text-stone-400 font-bold">Migration Trail: </span>
              <span className="font-semibold text-stone-800 dark:text-stone-200">
                {selectedMobileItem.visitedRooms.join(' ➔ ')}
              </span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              onClick={() => {
                setSelectedItemId(selectedMobileItem.itemId);
              }}
              className="px-3 py-1.5 bg-[#2D5A43] hover:bg-[#234634] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            >
              <span>View Item Full Profile</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
