// Accept comma-separated UTF-8 files with quoted and multiline fields.
export function readCSV(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i+1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === ',' && !quoted) { row.push(field.trim()); field = ''; }
    else if (ch === '\n' && !quoted) { row.push(field.trim()); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (quoted) throw Error('Tệp CSV thiếu dấu ngoặc kép đóng.');
  if (field || row.length) { row.push(field.trim()); rows.push(row); }
  return rows;
}
