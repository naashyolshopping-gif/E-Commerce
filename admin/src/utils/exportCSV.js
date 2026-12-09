export function downloadCSV(filename, columns, rows) {
  const escapeValue = (value) => {
    const text = value == null ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const csv = [columns, ...rows]
    .map((row) => row.map(escapeValue).join(","))
    .join("\r\n");
  // Prepend UTF-8 BOM so Microsoft Excel preserves special characters cleanly
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads an Excel 2003 XML (SpreadsheetML) workbook (.xls)
 * with styled headers and typed cells (String / Number) — zero external dependencies.
 */
export function downloadExcel(filename, columns, rows, sheetName = "Sheet1") {
  const escapeXml = (val) =>
    String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const safeSheet = escapeXml(String(sheetName || "Sheet1").replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Sheet1");

  const headerCells = columns
    .map(
      (col) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(col)}</Data></Cell>`
    )
    .join("");

  const bodyRows = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNumeric = typeof cell === "number" && Number.isFinite(cell);
          const type = isNumeric ? "Number" : "String";
          return `<Cell><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("\n");

  const colDefs = columns
    .map((col, idx) => {
      const maxLen = Math.min(
        45,
        Math.max(
          String(col || "").length,
          ...rows.map((r) => String(r[idx] ?? "").length)
        )
      );
      const width = Math.max(80, Math.round(maxLen * 7.2 + 20));
      return `<Column ss:AutoFitWidth="1" ss:Width="${width}"/>`;
    })
    .join("\n");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11"/>
    </Style>
    <Style ss:ID="Header">
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#F97316" ss:Pattern="Solid"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${safeSheet}">
    <Table>
      ${colDefs}
      <Row ss:Height="24">${headerCells}</Row>
      ${bodyRows}
    </Table>
  </Worksheet>
</Workbook>`;

  const finalName = filename.endsWith(".xls") ? filename : `${filename.replace(/\.(csv|xlsx?)$/i, "")}.xls`;
  const blob = new Blob([workbookXml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
