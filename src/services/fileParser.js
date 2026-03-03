const pdfParse = require('pdf-parse');

/**
 * Extract plain text from file buffer. Supports PDF and .txt (UTF-8).
 * Suppresses PDF font warnings (TT: undefined function) from the parser.
 */
async function extractTextFromFile(buffer, filename = '') {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') {
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      const data = await pdfParse(buffer);
      return data.text || '';
    } finally {
      console.warn = origWarn;
    }
  }
  return buffer.toString('utf8');
}

module.exports = { extractTextFromFile };
