# CSV Join Check

[Try the browser tool](https://kislapworks.deed.page/join.html) · [Download the standalone HTML](https://raw.githubusercontent.com/kislapworks/csv-join-check/main/index.html)

An order can appear more than once in a shop export and more than once in a shipment log. Joining on its ID can silently multiply sales totals. This small tool predicts the row count of a left or inner join and tells you which records to inspect. It works offline with two text files. No installation, account or API key is needed.

## Try it

Open `index.html` in a modern browser. For an offline copy, save the raw HTML link as `index.html` or download the repository ZIP and open the file inside the extracted folder.

The built-in example has six order rows and six event rows. A left join makes nine rows. Here is where the extra three come from.

| ID in the example | Records in A | Records in B | Joined rows | Extra A rows |
| --- | ---: | ---: | ---: | ---: |
| KW-02 | 1 | 2 | 2 | 1 |
| KW-04 | 2 | 2 | 4 | 2 |

1. Choose a left file A and a lookup file B. The first selection clears both example files.
2. Check the selected ID column and separator on each side. A single column per file is enough.
3. Check the expected counts. Choose **Ignore outer spaces** only if that is how your real merge works.
4. Save the exception positions if needed. The report includes one line per affected source record. Use the group number to find corresponding rows across the two files.

## Rules and limits

- IDs are case-sensitive text. Leading zeros matter. Empty and whitespace-only IDs never match. Different spreadsheet or database joins may handle these values differently.
- CSV record 1 is the header. Embedded line breaks inside quotes stay in the same record. Completely empty records are skipped but still take up a position.
- A shared ID with `m` left rows and `n` right rows creates `m × n` pairs. The tool counts these using a map and never constructs the full join. A left row without a match contributes one row to the left join.
- UTF-8 text with a comma, semicolon or tab separator. Each file may contain up to 5 MiB, 20,000 records after the header, 128 columns and 500,000 cells including headers. Each column must have a unique name.
- A repeated ID can be valid. Review the meaning of each row before changing anything. The check does not compare prices, reconcile money, edit files or create a merged data set.

## Privacy

The standalone page embeds the code and styles. Processing happens in the tab. No data is sent to a server during processing. The hosted copy receives ordinary web requests on page load. Use the offline version for sensitive work.

The exception CSV excludes original field values, IDs, headers and filenames. It includes positions, counts, labels and the trim setting. Aggregate counts may still be sensitive. Never attach real customer files to a public issue. Use a small fictional example.

## Development

The page requires no packages. With Node.js 20 or later, run these commands from this folder.

```sh
node build.mjs
node build.mjs --check
node --test join.test.cjs
```

Edit `join.cjs` for the parser and comparison, `ui.js` for interactions and `page.html.in` for the layout. The build embeds the JavaScript in the page and calculates its allowed script hash. Tests cover malformed files, exact matching, a large repeated key, export privacy and 300 comparisons against a simple nested loop.

Made with AI assistance by [Kislap Works](https://kislapworks.deed.page/). For a separate review of differing amounts across two reports, see the [order comparison example](https://kislapworks.deed.page/match.html).

MIT licensed.
