import { Meeting } from './types';
import { fullDateWithYear, isoDayOfWeek, meetingTitle, parseLocalDate, posterSectionRows, prettyTime } from './utils';

const BAND_COLORS: Record<number, string> = {
  1: 'rgb(57, 104, 137)', // Monday
  2: 'rgb(163, 83, 61)',  // Tuesday
  3: 'rgb(46, 113, 102)', // Wednesday
  4: 'rgb(75, 103, 78)',  // Thursday
  5: 'rgb(111, 101, 49)', // Friday
  6: 'rgb(157, 112, 56)', // Saturday
  7: 'rgb(156, 126, 52)', // Sunday
};

export function renderSchedulePosterDataUrl(
  congregation: string,
  meetings: Meeting[],
  period: string,
  departments: Array<[string, string]>
): string {
  const width = 1080;
  const margin = 62;
  const headerHeight = 209;
  const meetingTop = 22;
  const cardHeader = 74;
  const slotHeight = 80;
  const columns: Array<[string, string]> =
    departments.length > 0 ? departments : [['none', 'No departments configured']];

  const layouts = meetings.map((meeting) => {
    const counts: Record<string, number> = {};
    for (const s of meeting.slots) {
      counts[s.department] = (counts[s.department] ?? 0) + 1;
    }
    return posterSectionRows(
      columns.map(([id]) => id),
      counts
    );
  });

  const cardHeights = layouts.map((rows) => cardHeader + rows.reduce((sum, r) => sum + r.height, 0));
  const footerHeight = 72;
  const height = Math.max(
    800,
    Math.round(headerHeight + cardHeights.reduce((a, b) => a + b, 0) + meetings.length * meetingTop + footerHeight + 24)
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create canvas context for schedule poster.');

  // Fixed print parchment palette independent of app theme
  const paper = 'rgb(244, 240, 224)';
  const ink = 'rgb(39, 38, 32)';
  const muted = 'rgb(105, 100, 85)';
  const border = 'rgb(207, 199, 174)';
  const accent = 'rgb(43, 108, 99)';
  const fontFamily = '"Google Sans", system-ui, sans-serif';

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  // Title
  ctx.fillStyle = ink;
  ctx.font = `700 40px ${fontFamily}`;
  ctx.fillText('CONGREGATION ASSIGNMENT SCHEDULE', margin, 82);

  // Period rounded rectangle
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(margin, 112, 410, 48, 24);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 17px ${fontFamily}`;
  ctx.fillText(period.toUpperCase(), margin + 22, 143);

  // Top divider
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(margin, 190);
  ctx.lineTo(width - margin, 190);
  ctx.stroke();

  let y = headerHeight;
  meetings.forEach((meeting, meetingIndex) => {
    const cardHeight = cardHeights[meetingIndex];
    ctx.fillStyle = paper;
    ctx.fillRect(margin, y, width - margin * 2, cardHeight);

    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.strokeRect(margin, y, width - margin * 2, cardHeight);

    const parsedDate = parseLocalDate(meeting.date);
    const bandColor = parsedDate ? BAND_COLORS[isoDayOfWeek(parsedDate)] ?? accent : accent;
    ctx.fillStyle = bandColor;
    ctx.fillRect(margin + 2, y + 2, width - margin * 2 - 4, cardHeader - 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 22px ${fontFamily}`;
    ctx.fillText(`${meetingTitle(meeting).toUpperCase()} MEETING`, margin + 22, y + 47);

    const meta = `${fullDateWithYear(meeting.date)} · ${prettyTime(meeting.time)}`;
    ctx.font = `400 18px ${fontFamily}`;
    const metaWidth = ctx.measureText(meta).width;
    ctx.fillText(meta, width - margin - 22 - metaWidth, y + 46);

    const innerLeft = margin + 24;
    const innerRight = width - margin - 24;
    let sectionTop = y + cardHeader;

    for (const section of layouts[meetingIndex]) {
      const colWidth = (innerRight - innerLeft) / section.departments.length;
      section.departments.forEach((deptId, idx) => {
        const left = innerLeft + idx * colWidth;
        if (idx > 0) {
          ctx.strokeStyle = border;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(left - 16, sectionTop + 24);
          ctx.lineTo(left - 16, sectionTop + section.height - 24);
          ctx.stroke();
        }
        const label = (columns.find(([id]) => id === deptId)?.[1] ?? deptId).toUpperCase().slice(0, 22);
        ctx.fillStyle = accent;
        ctx.font = `700 19px ${fontFamily}`;
        ctx.fillText(label, left, sectionTop + 42);

        const deptSlots = meeting.slots.filter((s) => s.department === deptId);
        deptSlots.forEach((slot, slotIdx) => {
          const slotY = sectionTop + 80 + slotIdx * slotHeight;
          ctx.fillStyle = muted;
          ctx.font = `700 14px ${fontFamily}`;
          ctx.fillText(slot.label.toUpperCase().slice(0, 28), left, slotY);

          const person = slot.name?.trim() || '—';
          ctx.fillStyle = person === '—' ? muted : ink;
          ctx.font = person === '—' ? `400 19px ${fontFamily}` : `700 19px ${fontFamily}`;
          ctx.fillText(person, left, slotY + 27);
        });
      });
      sectionTop += section.height;
    }

    y += cardHeight + meetingTop;
  });

  // Footer
  const footerY = height - footerHeight;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(margin, footerY);
  ctx.lineTo(width - margin, footerY);
  ctx.stroke();

  const footerName = congregation.toUpperCase();
  ctx.fillStyle = muted;
  ctx.font = `700 22px ${fontFamily}`;
  const available = width - margin * 2;
  const textWidth = ctx.measureText(footerName).width;
  if (textWidth > available) {
    ctx.save();
    ctx.translate(margin, footerY + 43);
    ctx.scale(available / textWidth, 1);
    ctx.fillText(footerName, 0, 0);
    ctx.restore();
  } else {
    ctx.fillText(footerName, margin, footerY + 43);
  }

  return canvas.toDataURL('image/png');
}

export async function encodeAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const crop = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - crop) / 2;
  const sy = (bitmap.height - crop) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare image.');
  ctx.drawImage(bitmap, sx, sy, crop, crop, 0, 0, 256, 256);
  bitmap.close?.();
  return canvas.toDataURL('image/webp', 0.82);
}
