/**
 * Bộ phân tích file nhập hàng loạt: hỗ trợ Excel (.xlsx), JSON (.json),
 * CSV (.csv) và dữ liệu dán trực tiếp từ Excel / Google Sheets (TSV/CSV).
 * Tự chuẩn hóa tiêu đề cột (không phân biệt dấu tiếng Việt, hoa/thường,
 * khoảng trắng) để người dùng dùng file sẵn có mà không cần sửa từng tên cột.
 */
const ExcelJS = require('exceljs');
const ApiError = require('./apiError');

/**
 * Chuẩn hóa tên cột: bỏ dấu tiếng Việt, chuyển chữ thường, bỏ ký tự đặc biệt.
 * VD: "Tên sản phẩm *" -> "tensanpham", "SalePrice" -> "saleprice"
 */
function normalizeKey(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Chuyển đổi giá trị ô từ ExcelJS (có thể là object formula/richText/hyperlink/Date)
 * về kiểu đơn giản (string / number / Date).
 */
function extractCellValue(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if (val.result !== undefined) return extractCellValue(val.result);
    if (Array.isArray(val.richText)) return val.richText.map((r) => r.text || '').join('');
    if (val.text !== undefined) return String(val.text);
    if (val.hyperlink !== undefined) return String(val.text || val.hyperlink);
    return '';
  }
  return typeof val === 'string' ? val.trim() : val;
}

/**
 * Parse file .xlsx bằng ExcelJS (đã có sẵn trong backend).
 */
async function parseExcelBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new ApiError(400, 'File Excel không có trang tính (worksheet) nào');

  const headers = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = String(extractCellValue(cell.value) || '').trim();
  });

  if (headers.filter(Boolean).length === 0) {
    throw new ApiError(400, 'Dòng tiêu đề (dòng 1) của file Excel đang trống');
  }

  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    let hasValue = false;
    headers.forEach((h, colNumber) => {
      if (!h) return;
      const v = extractCellValue(row.getCell(colNumber).value);
      if (v !== '' && v !== null && v !== undefined) hasValue = true;
      obj[h] = v;
    });
    if (hasValue) rows.push(obj);
  });

  return rows;
}

/**
 * Parse chuỗi CSV hoặc TSV (dán trực tiếp từ Excel/Google Sheets).
 * Tự nhận diện dấu phân cách: tab (\t), chấm phẩy (;), hoặc dấu phẩy (,).
 */
function parseDelimitedText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!clean) return [];

  const firstLine = clean.split('\n')[0] || '';
  let delimiter = ',';
  if (firstLine.includes('\t')) delimiter = '\t';
  else if (firstLine.split(';').length > firstLine.split(',').length) delimiter = ';';

  // Parser chuẩn hỗ trợ dấu ngoặc kép "..."
  const matrix = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c !== '')) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== '')) matrix.push(row);

  if (matrix.length < 2) {
    throw new ApiError(400, 'Dữ liệu bảng cần có ít nhất 1 dòng tiêu đề và 1 dòng nội dung');
  }

  const headers = matrix[0];
  return matrix.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = cols[idx] !== undefined ? cols[idx] : '';
    });
    return obj;
  });
}

/**
 * Parse chuỗi JSON: hỗ trợ mảng [...] hoặc object { items: [...] } / { data: [...] }.
 */
function parseJsonText(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim());
  } catch {
    throw new ApiError(400, 'Nội dung JSON không hợp lệ — kiểm tra lại cú pháp dấu ngoặc và dấu phẩy');
  }

  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed.items)) return parsed.items;
  if (parsed && Array.isArray(parsed.data)) return parsed.data;
  if (parsed && typeof parsed === 'object') return [parsed];
  throw new ApiError(400, 'File JSON phải chứa một mảng danh sách các đối tượng [...]');
}

/**
 * Nhận file upload (multer memory) hoặc text dán trực tiếp và trả về mảng object thô.
 */
async function parseIncomingData({ file, text, format, rows }) {
  if (Array.isArray(rows)) {
    return rows;
  }

  if (file) {
    const lowerName = (file.originalname || '').toLowerCase();
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xlsm')) {
      return parseExcelBuffer(file.buffer);
    }
    if (lowerName.endsWith('.json') || file.mimetype === 'application/json') {
      return parseJsonText(file.buffer.toString('utf-8'));
    }
    if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
      return parseDelimitedText(file.buffer.toString('utf-8'));
    }
    throw new ApiError(400, 'Chỉ hỗ trợ file Excel (.xlsx), JSON (.json) hoặc CSV (.csv)');
  }

  if (typeof text === 'string' && text.trim()) {
    const trimmed = text.trim();
    if (format === 'json' || trimmed.startsWith('[') || trimmed.startsWith('{')) {
      return parseJsonText(trimmed);
    }
    return parseDelimitedText(trimmed);
  }

  throw new ApiError(400, 'Chưa có file hoặc dữ liệu để nhập');
}

/**
 * Ánh xạ 1 dòng dữ liệu thô sang object chuẩn theo bảng alias tên cột.
 * fieldMap: { targetKey: ['alias1', 'alias2', ...] }
 */
function mapRowByAliases(rawRow, fieldMap) {
  const normalizedEntries = {};
  for (const [k, v] of Object.entries(rawRow || {})) {
    const nk = normalizeKey(k);
    if (nk && normalizedEntries[nk] === undefined) {
      normalizedEntries[nk] = v;
    }
  }

  const out = {};
  for (const [targetKey, aliases] of Object.entries(fieldMap)) {
    let val = '';
    for (const alias of aliases) {
      const nk = normalizeKey(alias);
      if (normalizedEntries[nk] !== undefined && normalizedEntries[nk] !== '') {
        val = normalizedEntries[nk];
        break;
      }
    }
    out[targetKey] = val;
  }
  return out;
}

/**
 * Parse số tiền / số lượng linh hoạt (bỏ dấu chấm/phẩy phân cách nghìn, chữ "đ", khoảng trắng).
 */
function parseNumber(val, fallback = 0) {
  if (val === '' || val === null || val === undefined) return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/[đdVNĐ\s,._]/gi, '').replace(/[^0-9-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && cleaned !== '' ? n : fallback;
}

/**
 * Sinh file Excel mẫu (.xlsx) bằng ExcelJS với dòng tiêu đề có màu và dòng ví dụ.
 */
async function buildExcelTemplate(sheetName, columns, sampleRows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 22 }));

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0D9488' },
  };

  for (const r of sampleRows) {
    ws.addRow(r);
  }

  return wb.xlsx.writeBuffer();
}

module.exports = {
  normalizeKey,
  parseIncomingData,
  mapRowByAliases,
  parseNumber,
  buildExcelTemplate,
};
