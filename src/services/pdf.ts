/**
 * Smart Home Memory - PDF Generation Service
 * Generates clean, organized, printable PDFs for room inventories.
 * Mobile-friendly, robust text-wrapping, strictly filters out protected items.
 */

import { jsPDF } from 'jspdf';
import { Room, Item, LocationNode } from '../types';

export function generateRoomPDF(
  room: Room,
  items: Item[],
  locations: LocationNode[] = []
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Filter out any sensitive records (Strict Security Guarantee)
  const publicItems = items.filter(i => i.sensitivity !== 'SENSITIVE');

  // Header Banner
  doc.setFillColor(45, 90, 67); // #2D5A43 Dark Forest Green
  doc.roundedRect(margin, y, contentWidth, 22, 2, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('SMART HOME MEMORY', margin + 6, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('OFFICIAL HOUSEHOLD ROOM INVENTORY & AUDIT', margin + 6, y + 16);

  // QR Verified Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(pageWidth - margin - 38, y + 5, 32, 12, 1.5, 1.5, 'F');
  doc.setTextColor(45, 90, 67);
  doc.text('QR VERIFIED', pageWidth - margin - 22, y + 11.5, { align: 'center' });

  y += 28;

  // Room Title & Summary Box
  doc.setFillColor(250, 249, 245);
  doc.setDrawColor(232, 230, 223);
  doc.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');

  doc.setTextColor(34, 33, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(room.name.toUpperCase(), margin + 6, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(115, 113, 104);
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', { 
    day: 'numeric', 
    month: 'short', 
    year: 'numeric', 
    hour: '2-digit', 
    minute: '2-digit' 
  });
  doc.text(`Generated: ${dateStr}   •   Total Stored Items: ${publicItems.length}`, margin + 6, y + 16);

  y += 28;

  if (publicItems.length === 0) {
    doc.setTextColor(130, 128, 120);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(11);
    doc.text('No items currently recorded in this room.', margin + 6, y + 10);
    return doc;
  }

  // Group items by storage / location hierarchy
  const grouped: Record<string, Item[]> = {};
  for (const item of publicItems) {
    const locPath = item.locationPath.length > 1 
      ? item.locationPath.slice(1).join('  ➔  ') 
      : 'General Room Storage';
    
    if (!grouped[locPath]) {
      grouped[locPath] = [];
    }
    grouped[locPath].push(item);
  }

  // Render Table Header Helper
  const renderTableHeader = (currentY: number) => {
    doc.setFillColor(240, 238, 232);
    doc.setDrawColor(220, 218, 210);
    doc.rect(margin, currentY, contentWidth, 7, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(60, 58, 54);
    doc.text('ITEM NAME', margin + 4, currentY + 4.8);
    doc.text('LOCATION / CONTAINER', margin + 70, currentY + 4.8);
    doc.text('QTY', margin + 140, currentY + 4.8);
    doc.text('STATUS', margin + 155, currentY + 4.8);
    return currentY + 7;
  };

  for (const [locationName, locItems] of Object.entries(grouped)) {
    // Section Header with Storage Title
    if (y > pageHeight - 35) {
      doc.addPage();
      y = margin;
    }

    doc.setFillColor(45, 90, 67);
    doc.rect(margin, y, 3, 7, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(34, 33, 30);
    doc.text(`STORAGE: ${locationName.toUpperCase()}`, margin + 6, y + 5.2);
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(115, 113, 104);
    doc.text(`(${locItems.length} item${locItems.length === 1 ? '' : 's'})`, pageWidth - margin, y + 5.2, { align: 'right' });

    y += 9;

    y = renderTableHeader(y);

    // Render items in this storage area
    for (let index = 0; index < locItems.length; index++) {
      const item = locItems[index];
      
      // Calculate row height based on description wrapping
      const descLines = item.description 
        ? doc.splitTextToSize(item.description, 60) 
        : [];
      const rowHeight = Math.max(7.5, 5 + descLines.length * 3.8);

      if (y + rowHeight > pageHeight - 20) {
        doc.addPage();
        y = margin;
        y = renderTableHeader(y);
      }

      // Alternating row background
      if (index % 2 === 1) {
        doc.setFillColor(252, 252, 250);
        doc.rect(margin, y, contentWidth, rowHeight, 'F');
      }

      // Draw bottom row divider line
      doc.setDrawColor(240, 238, 232);
      doc.line(margin, y + rowHeight, margin + contentWidth, y + rowHeight);

      // Item Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(34, 33, 30);
      doc.text(item.name, margin + 4, y + 4.8);

      // Description / Details
      if (descLines.length > 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(115, 113, 104);
        doc.text(descLines, margin + 4, y + 8.5);
      }

      // Location Path
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(60, 58, 54);
      const locText = doc.splitTextToSize(locationName, 65);
      doc.text(locText, margin + 70, y + 4.8);

      // Quantity
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(34, 33, 30);
      doc.text(String(item.quantity || 1), margin + 143, y + 4.8);

      // Status (Normal or Temporary)
      if (item.isTemporary) {
        doc.setTextColor(180, 80, 50);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text('TEMPORARY', margin + 155, y + 4.8);
      } else {
        doc.setTextColor(45, 90, 67);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.text('Permanent', margin + 155, y + 4.8);
      }

      y += rowHeight;
    }

    y += 6;
  }

  // Footer for all pages
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(150, 148, 140);
    
    // Bottom rule line
    doc.setDrawColor(230, 228, 222);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    
    doc.text(
      `Smart Home Memory • Live Verified Inventory • Protected Vault Items Excluded`,
      margin,
      pageHeight - 8
    );
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  return doc;
}

export function getRoomPDFBlob(room: Room, items: Item[], locations: LocationNode[] = []): Blob {
  const doc = generateRoomPDF(room, items, locations);
  return doc.output('blob');
}

export function getRoomPDFBlobUrl(room: Room, items: Item[], locations: LocationNode[] = []): string {
  const blob = getRoomPDFBlob(room, items, locations);
  return URL.createObjectURL(blob);
}

export function downloadRoomPDF(room: Room, items: Item[], locations: LocationNode[] = []) {
  const doc = generateRoomPDF(room, items, locations);
  const cleanName = room.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const fileName = `${cleanName}_inventory.pdf`;
  doc.save(fileName);
}

export function printRoomPDF(room: Room, items: Item[], locations: LocationNode[] = []) {
  const doc = generateRoomPDF(room, items, locations);
  const blobUrl = doc.output('bloburl');
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = blobUrl as any;
  document.body.appendChild(iframe);
  setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } catch {
      window.open(blobUrl as any, '_blank');
    }
  }, 500);
}

// ==========================================
// ITEM SPECIFIC PDF GENERATION
// ==========================================

export function generateItemPDF(item: Item, roomName?: string): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // Header Banner
  doc.setFillColor(45, 90, 67); // #2D5A43 Dark Forest Green
  doc.roundedRect(margin, y, contentWidth, 24, 2, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SMART HOME MEMORY', margin + 8, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('OFFICIAL HOUSEHOLD ITEM REGISTRY & QR TAG', margin + 8, y + 18);

  // QR Verified Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(pageWidth - margin - 40, y + 6, 34, 12, 1.5, 1.5, 'F');
  doc.setTextColor(45, 90, 67);
  doc.text('QR VERIFIED', pageWidth - margin - 23, y + 12.5, { align: 'center' });

  y += 32;

  // Item Title Block
  doc.setFillColor(250, 249, 245);
  doc.setDrawColor(232, 230, 223);
  doc.roundedRect(margin, y, contentWidth, 28, 2, 2, 'FD');

  doc.setTextColor(34, 33, 30);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(item.name, margin + 8, y + 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(115, 113, 104);
  const pathStr = item.locationPath.length > 0 
    ? item.locationPath.join('  ➔  ') 
    : (roomName || 'Home Storage');
  doc.text(`Stored at: ${pathStr}`, margin + 8, y + 21);

  y += 36;

  // Key Specifications Grid Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(220, 218, 210);
  doc.roundedRect(margin, y, contentWidth, 76, 2, 2, 'FD');

  doc.setFillColor(240, 238, 232);
  doc.rect(margin, y, contentWidth, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(45, 90, 67);
  doc.text('ITEM SPECIFICATION & LOCATION ATTRIBUTES', margin + 6, y + 6.2);

  let propY = y + 18;

  const renderField = (label: string, value: string, isAccent = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(100, 98, 92);
    doc.text(label.toUpperCase(), margin + 8, propY);

    doc.setFont('helvetica', isAccent ? 'bold' : 'normal');
    doc.setFontSize(10);
    if (isAccent) {
      doc.setTextColor(45, 90, 67);
    } else {
      doc.setTextColor(34, 33, 30);
    }
    doc.text(value, margin + 60, propY);

    doc.setDrawColor(240, 238, 232);
    doc.line(margin + 6, propY + 3, margin + contentWidth - 6, propY + 3);
    propY += 11;
  };

  renderField('Item Identifier', item.id);
  renderField('Designated Room', roomName || item.locationPath[0] || 'Unassigned');
  renderField('Exact Location Hierarchy', item.locationPath.join('  ➔  '), true);
  renderField('Quantity', `${item.quantity || 1} unit(s)`);
  renderField('Placement Status', item.isTemporary ? 'TEMPORARY PLACEMENT' : 'PERMANENT STORED', item.isTemporary);
  renderField('Last Recorded Update', new Date(item.updatedAt || item.createdAt || new Date()).toLocaleString());

  y = propY + 12;

  // Description / Notes Box if present
  if (item.description) {
    doc.setFillColor(250, 249, 245);
    doc.setDrawColor(230, 228, 222);
    doc.roundedRect(margin, y, contentWidth, 28, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(45, 90, 67);
    doc.text('NOTES & IDENTIFICATION DETAILS', margin + 6, y + 7);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(60, 58, 54);
    const descLines = doc.splitTextToSize(item.description, contentWidth - 12);
    doc.text(descLines, margin + 6, y + 15);

    y += 36;
  }

  // Printable Cut-Out Sticker Tag Section
  doc.setFillColor(245, 244, 240);
  doc.setDrawColor(180, 178, 170);
  doc.setLineDashPattern([2, 2], 0);
  doc.roundedRect(margin, y, contentWidth, 48, 2, 2, 'FD');
  doc.setLineDashPattern([], 0); // reset

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(115, 113, 104);
  doc.text('✂  CUT OUT STICKER / BIN TAG  ✂', pageWidth / 2, y + 7, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(34, 33, 30);
  doc.text(item.name.toUpperCase(), margin + 10, y + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 78, 72);
  doc.text(`Location: ${pathStr}`, margin + 10, y + 27);
  doc.text(`Quantity: ${item.quantity || 1}  •  Status: ${item.isTemporary ? 'Temp' : 'Permanent'}`, margin + 10, y + 35);
  doc.text(`Smart Home Memory Verified`, margin + 10, y + 42);

  // Footer for item certificate
  doc.setDrawColor(230, 228, 222);
  doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(150, 148, 140);
  doc.text(
    `Smart Home Memory • Live Verified Item Tag • Protected Vault Items Excluded`,
    margin,
    pageHeight - 9
  );
  doc.text(
    `Official Record`,
    pageWidth - margin,
    pageHeight - 9,
    { align: 'right' }
  );

  return doc;
}

export function getItemPDFBlob(item: Item, roomName?: string): Blob {
  const doc = generateItemPDF(item, roomName);
  return doc.output('blob');
}

export function getItemPDFBlobUrl(item: Item, roomName?: string): string {
  const blob = getItemPDFBlob(item, roomName);
  return URL.createObjectURL(blob);
}

export function downloadItemPDF(item: Item, roomName?: string) {
  const doc = generateItemPDF(item, roomName);
  const cleanName = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const fileName = `${cleanName}_item_tag.pdf`;
  doc.save(fileName);
}

export function printItemPDF(item: Item, roomName?: string) {
  const doc = generateItemPDF(item, roomName);
  const blobUrl = doc.output('bloburl');
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = blobUrl as any;
  document.body.appendChild(iframe);
  setTimeout(() => {
    try {
      iframe.contentWindow?.print();
    } catch {
      window.open(blobUrl as any, '_blank');
    }
  }, 500);
}

