# 제3자 구성요소 고지 (Third-Party Notices)

> **이 목록은 `node web/scripts/gen_licenses.mjs` 가 만든다. 손으로 고치지 마라.**
> 손으로 적으면 의존성을 올릴 때 조용히 어긋나고, 어긋난 고지는 없느니만 못하다 —
> 지키고 있다고 믿게 만들기 때문이다. 고칠 것이 있으면 그 스크립트를 고치고 다시 돌려라.

이 저장소 자체는 상용 비공개다 ([`LICENSE`](LICENSE)). **아래 구성요소에는 그
라이선스가 적용되지 않고 각자의 라이선스가 그대로 적용된다.** 원문은 전부
[`web/public/licenses/`](web/public/licenses/) 에 함께 배포한다.

구성요소 **168건**. 라이선스별로는 (MIT AND Zlib) 1건, (MIT OR GPL-3.0-or-later) 2건, 0BSD 1건, Apache-2.0 7건, Apache-2.0 + BSD 계열 2건, BSD 1건, BSD 계열 4건, BSD-2-Clause 4건, BSD-3-Clause 1건, BlueOak-1.0.0 1건, CC0-1.0 1건, ISC 8건, MIT 122건, MIT 계열 2건, MIT, Apache-2.0, BSD-3-Clause, ISC 외 1건, OFL-1.1 9건, PSF-2.0 1건.

## ⚠ 카피레프트(GPL 계열)가 섞여 있다

이 저장소는 상용 비공개인데, 아래 구성요소는 GPL 계열 조건을 달고 함께 배포된다.
**여기서는 사실만 적는다. 법적 판단은 하지 않는다.** 배포 전에 사람이 판단할 일이다.

| 구성요소 | 고지가 덮는 자리 | 원문 |
| --- | --- | --- |
| jszip | `번들` | [`jszip.LICENSE`](web/public/licenses/jszip.LICENSE) |

## 상류가 전문을 배포하지 않는 것

아래는 상류가 라이선스 전문 파일을 담지 않아, 배포본에서 확인한 **저작권 고지
원문**만 실은 것이다. 전문을 이쪽에서 대신 적어 넣지 않는다 — 기억이나 템플릿에서
옮겨 적은 전문은 상류가 실제로 건 조건과 다를 수 있고, 그런 고지는 법적으로
쓸모가 없다. 각 파일 안에 그 사실과 확인한 자리를 적어 두었다.

| 구성요소 | 선언된 라이선스 | 확인한 자리 |
| --- | --- | --- |
| @pdf-lib/fontkit | MIT | `node_modules/@pdf-lib/fontkit/README.md 의 라이선스 절` |
| qrcode-generator | MIT | `node_modules/qrcode-generator/dist/qrcode.mjs 의 머리말 주석` |

## 직접 의존하는 npm 패키지 (21)

`web/package.json` 의 `dependencies`. 번들에 실려 사용자에게 배포된다.

| 이름 | 판본 | 라이선스 | 원문 |
| --- | --- | --- | --- |
| docx | 9.16.2 | MIT | [`docx.LICENSE`](web/public/licenses/docx.LICENSE) |
| @embedpdf/pdfium | 2.15.1 | MIT | [`embedpdf-pdfium.LICENSE`](web/public/licenses/embedpdf-pdfium.LICENSE) |
| exceljs | 4.4.0 | MIT | [`exceljs.LICENSE`](web/public/licenses/exceljs.LICENSE) |
| fflate | 0.8.3 | MIT | [`fflate.LICENSE`](web/public/licenses/fflate.LICENSE) |
| @fortune-sheet/react | 1.0.4 | MIT | [`fortune-sheet-react.LICENSE`](web/public/licenses/fortune-sheet-react.LICENSE) |
| mammoth | 1.13.1 | BSD-2-Clause | [`mammoth.LICENSE`](web/public/licenses/mammoth.LICENSE) |
| pdf-lib | 1.17.1 | MIT | [`pdf-lib.LICENSE`](web/public/licenses/pdf-lib.LICENSE) |
| @pdf-lib/fontkit | 1.1.1 | MIT · 전문 없음 | [`pdf-lib-fontkit.LICENSE`](web/public/licenses/pdf-lib-fontkit.LICENSE) |
| pdfjs-dist | 6.3.289 | Apache-2.0 | [`pdfjs-dist.LICENSE`](web/public/licenses/pdfjs-dist.LICENSE) |
| qrcode-generator | 2.0.4 | MIT · 전문 없음 | [`qrcode-generator.LICENSE`](web/public/licenses/qrcode-generator.LICENSE) |
| react | 19.3.1 | MIT | [`react.LICENSE`](web/public/licenses/react.LICENSE) |
| react-dom | 19.3.1 | MIT | [`react-dom.LICENSE`](web/public/licenses/react-dom.LICENSE) |
| @rhwp/core | 0.8.7 | MIT | [`rhwp-core.LICENSE`](web/public/licenses/rhwp-core.LICENSE) |
| @tiptap/core | 3.35.2 | MIT | [`tiptap-core.LICENSE`](web/public/licenses/tiptap-core.LICENSE) |
| @tiptap/extension-image | 3.35.2 | MIT | [`tiptap-extension-image.LICENSE`](web/public/licenses/tiptap-extension-image.LICENSE) |
| @tiptap/extension-table | 3.35.2 | MIT | [`tiptap-extension-table.LICENSE`](web/public/licenses/tiptap-extension-table.LICENSE) |
| @tiptap/extension-text-align | 3.35.2 | MIT | [`tiptap-extension-text-align.LICENSE`](web/public/licenses/tiptap-extension-text-align.LICENSE) |
| @tiptap/extension-text-style | 3.35.2 | MIT | [`tiptap-extension-text-style.LICENSE`](web/public/licenses/tiptap-extension-text-style.LICENSE) |
| @tiptap/pm | 3.35.2 | MIT | [`tiptap-pm.LICENSE`](web/public/licenses/tiptap-pm.LICENSE) |
| @tiptap/starter-kit | 3.35.2 | MIT | [`tiptap-starter-kit.LICENSE`](web/public/licenses/tiptap-starter-kit.LICENSE) |
| xlsx | 0.20.3 | Apache-2.0 | [`xlsx.LICENSE`](web/public/licenses/xlsx.LICENSE) |

## 딸려 오는 런타임 npm 패키지 (125)

위 패키지가 끌고 오는 것. 직접 적지 않았을 뿐 **번들에는 똑같이 실린다** — 이를테면 pako 는 pdf-lib 를 타고 들어온다.

| 이름 | 판본 | 라이선스 | 원문 |
| --- | --- | --- | --- |
| archiver | 5.3.2 | MIT | [`archiver.LICENSE`](web/public/licenses/archiver.LICENSE) |
| archiver-utils | 2.1.0 | MIT | [`archiver-utils.LICENSE`](web/public/licenses/archiver-utils.LICENSE) |
| argparse | 3.0.4 | PSF-2.0 | [`argparse.LICENSE`](web/public/licenses/argparse.LICENSE) |
| async | 3.2.6 | MIT | [`async.LICENSE`](web/public/licenses/async.LICENSE) |
| balanced-match | 1.0.2 | MIT | [`balanced-match.LICENSE`](web/public/licenses/balanced-match.LICENSE) |
| base64-js | 1.5.1 | MIT | [`base64-js.LICENSE`](web/public/licenses/base64-js.LICENSE) |
| bessel | 1.0.2 | Apache-2.0 | [`bessel.LICENSE`](web/public/licenses/bessel.LICENSE) |
| bl | 4.1.0 | MIT | [`bl.LICENSE`](web/public/licenses/bl.LICENSE) |
| brace-expansion | 1.1.22 | MIT | [`brace-expansion.LICENSE`](web/public/licenses/brace-expansion.LICENSE) |
| buffer | 5.7.1 | MIT | [`buffer.LICENSE`](web/public/licenses/buffer.LICENSE) |
| buffer-crc32 | 0.2.13 | MIT | [`buffer-crc32.LICENSE`](web/public/licenses/buffer-crc32.LICENSE) |
| compress-commons | 4.1.2 | MIT | [`compress-commons.LICENSE`](web/public/licenses/compress-commons.LICENSE) |
| concat-map | 0.0.1 | MIT | [`concat-map.LICENSE`](web/public/licenses/concat-map.LICENSE) |
| crc-32 | 1.2.2 | Apache-2.0 | [`crc-32.LICENSE`](web/public/licenses/crc-32.LICENSE) |
| crc32-stream | 4.0.3 | MIT | [`crc32-stream.LICENSE`](web/public/licenses/crc32-stream.LICENSE) |
| dayjs | 1.11.23 | MIT | [`dayjs.LICENSE`](web/public/licenses/dayjs.LICENSE) |
| dingbat-to-unicode | 1.0.2 | BSD-2-Clause | [`dingbat-to-unicode.LICENSE`](web/public/licenses/dingbat-to-unicode.LICENSE) |
| duck | 0.1.12 | BSD | [`duck.LICENSE`](web/public/licenses/duck.LICENSE) |
| end-of-stream | 1.4.5 | MIT | [`end-of-stream.LICENSE`](web/public/licenses/end-of-stream.LICENSE) |
| fast-csv | 4.3.6 | MIT | [`fast-csv.LICENSE`](web/public/licenses/fast-csv.LICENSE) |
| @fast-csv/format | 4.3.5 | MIT | [`fast-csv-format.LICENSE`](web/public/licenses/fast-csv-format.LICENSE) |
| @fast-csv/parse | 4.3.6 | MIT | [`fast-csv-parse.LICENSE`](web/public/licenses/fast-csv-parse.LICENSE) |
| @formulajs/formulajs | 2.9.3 | MIT | [`formulajs-formulajs.LICENSE`](web/public/licenses/formulajs-formulajs.LICENSE) |
| @fortune-sheet/core | 1.0.4 | MIT | [`fortune-sheet-core.LICENSE`](web/public/licenses/fortune-sheet-core.LICENSE) |
| @fortune-sheet/formula-parser | 0.2.13 | MIT | [`fortune-sheet-formula-parser.LICENSE`](web/public/licenses/fortune-sheet-formula-parser.LICENSE) |
| fs-constants | 1.0.0 | MIT | [`fs-constants.LICENSE`](web/public/licenses/fs-constants.LICENSE) |
| fs.realpath | 1.0.0 | ISC | [`fs.realpath.LICENSE`](web/public/licenses/fs.realpath.LICENSE) |
| glob | 7.2.3 | ISC | [`glob.LICENSE`](web/public/licenses/glob.LICENSE) |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | [`graceful-fs.LICENSE`](web/public/licenses/graceful-fs.LICENSE) |
| ieee754 | 1.2.1 | BSD-3-Clause | [`ieee754.LICENSE`](web/public/licenses/ieee754.LICENSE) |
| immediate | 3.0.6 | MIT | [`immediate.LICENSE`](web/public/licenses/immediate.LICENSE) |
| immer | 9.0.21 | MIT | [`immer.LICENSE`](web/public/licenses/immer.LICENSE) |
| inflight | 1.0.6 | ISC | [`inflight.LICENSE`](web/public/licenses/inflight.LICENSE) |
| inherits | 2.0.4 | ISC | [`inherits.LICENSE`](web/public/licenses/inherits.LICENSE) |
| jstat | 1.9.6 | MIT | [`jstat.LICENSE`](web/public/licenses/jstat.LICENSE) |
| jszip | 3.10.2 | (MIT OR GPL-3.0-or-later) | [`jszip.LICENSE`](web/public/licenses/jszip.LICENSE) |
| lazystream | 1.0.1 | MIT | [`lazystream.LICENSE`](web/public/licenses/lazystream.LICENSE) |
| lie | 3.3.0 | MIT | [`lie.LICENSE`](web/public/licenses/lie.LICENSE) |
| linkifyjs | 4.4.0 | MIT | [`linkifyjs.LICENSE`](web/public/licenses/linkifyjs.LICENSE) |
| lodash | 4.18.1 | MIT | [`lodash.LICENSE`](web/public/licenses/lodash.LICENSE) |
| lodash.defaults | 4.2.0 | MIT | [`lodash.defaults.LICENSE`](web/public/licenses/lodash.defaults.LICENSE) |
| lodash.difference | 4.5.0 | MIT | [`lodash.difference.LICENSE`](web/public/licenses/lodash.difference.LICENSE) |
| lodash.escaperegexp | 4.1.2 | MIT | [`lodash.escaperegexp.LICENSE`](web/public/licenses/lodash.escaperegexp.LICENSE) |
| lodash.flatten | 4.4.0 | MIT | [`lodash.flatten.LICENSE`](web/public/licenses/lodash.flatten.LICENSE) |
| lodash.groupby | 4.6.0 | MIT | [`lodash.groupby.LICENSE`](web/public/licenses/lodash.groupby.LICENSE) |
| lodash.isboolean | 3.0.3 | MIT | [`lodash.isboolean.LICENSE`](web/public/licenses/lodash.isboolean.LICENSE) |
| lodash.isequal | 4.5.0 | MIT | [`lodash.isequal.LICENSE`](web/public/licenses/lodash.isequal.LICENSE) |
| lodash.isfunction | 3.0.9 | MIT | [`lodash.isfunction.LICENSE`](web/public/licenses/lodash.isfunction.LICENSE) |
| lodash.isnil | 4.0.0 | MIT | [`lodash.isnil.LICENSE`](web/public/licenses/lodash.isnil.LICENSE) |
| lodash.isplainobject | 4.0.6 | MIT | [`lodash.isplainobject.LICENSE`](web/public/licenses/lodash.isplainobject.LICENSE) |
| lodash.isundefined | 3.0.1 | MIT | [`lodash.isundefined.LICENSE`](web/public/licenses/lodash.isundefined.LICENSE) |
| lodash.union | 4.6.0 | MIT | [`lodash.union.LICENSE`](web/public/licenses/lodash.union.LICENSE) |
| lodash.uniq | 4.5.0 | MIT | [`lodash.uniq.LICENSE`](web/public/licenses/lodash.uniq.LICENSE) |
| lop | 0.4.2 | BSD-2-Clause | [`lop.LICENSE`](web/public/licenses/lop.LICENSE) |
| minimatch | 3.1.5 | ISC | [`minimatch.LICENSE`](web/public/licenses/minimatch.LICENSE) |
| nanoid | 3.3.19 | MIT | [`nanoid.LICENSE`](web/public/licenses/nanoid.LICENSE) |
| normalize-path | 3.0.0 | MIT | [`normalize-path.LICENSE`](web/public/licenses/normalize-path.LICENSE) |
| numeral | 2.0.6 | MIT | [`numeral.LICENSE`](web/public/licenses/numeral.LICENSE) |
| once | 1.4.0 | ISC | [`once.LICENSE`](web/public/licenses/once.LICENSE) |
| option | 0.2.4 | BSD-2-Clause | [`option.LICENSE`](web/public/licenses/option.LICENSE) |
| orderedmap | 2.1.1 | MIT | [`orderedmap.LICENSE`](web/public/licenses/orderedmap.LICENSE) |
| pako | 1.0.11 | (MIT AND Zlib) | [`pako.LICENSE`](web/public/licenses/pako.LICENSE) |
| path-is-absolute | 1.0.1 | MIT | [`path-is-absolute.LICENSE`](web/public/licenses/path-is-absolute.LICENSE) |
| @pdf-lib/standard-fonts | 1.0.0 | MIT | [`pdf-lib-standard-fonts.LICENSE`](web/public/licenses/pdf-lib-standard-fonts.LICENSE) |
| @pdf-lib/upng | 1.0.1 | MIT | [`pdf-lib-upng.LICENSE`](web/public/licenses/pdf-lib-upng.LICENSE) |
| prosemirror-changeset | 2.4.7 | MIT | [`prosemirror-changeset.LICENSE`](web/public/licenses/prosemirror-changeset.LICENSE) |
| prosemirror-commands | 1.7.2 | MIT | [`prosemirror-commands.LICENSE`](web/public/licenses/prosemirror-commands.LICENSE) |
| prosemirror-dropcursor | 1.8.4 | MIT | [`prosemirror-dropcursor.LICENSE`](web/public/licenses/prosemirror-dropcursor.LICENSE) |
| prosemirror-gapcursor | 1.4.1 | MIT | [`prosemirror-gapcursor.LICENSE`](web/public/licenses/prosemirror-gapcursor.LICENSE) |
| prosemirror-history | 1.5.3 | MIT | [`prosemirror-history.LICENSE`](web/public/licenses/prosemirror-history.LICENSE) |
| prosemirror-inputrules | 1.7.0 | MIT | [`prosemirror-inputrules.LICENSE`](web/public/licenses/prosemirror-inputrules.LICENSE) |
| prosemirror-keymap | 1.2.3 | MIT | [`prosemirror-keymap.LICENSE`](web/public/licenses/prosemirror-keymap.LICENSE) |
| prosemirror-model | 1.25.13 | MIT | [`prosemirror-model.LICENSE`](web/public/licenses/prosemirror-model.LICENSE) |
| prosemirror-schema-list | 1.6.1 | MIT | [`prosemirror-schema-list.LICENSE`](web/public/licenses/prosemirror-schema-list.LICENSE) |
| prosemirror-state | 1.4.4 | MIT | [`prosemirror-state.LICENSE`](web/public/licenses/prosemirror-state.LICENSE) |
| prosemirror-tables | 1.8.5 | MIT | [`prosemirror-tables.LICENSE`](web/public/licenses/prosemirror-tables.LICENSE) |
| prosemirror-transform | 1.12.8 | MIT | [`prosemirror-transform.LICENSE`](web/public/licenses/prosemirror-transform.LICENSE) |
| prosemirror-view | 1.44.2 | MIT | [`prosemirror-view.LICENSE`](web/public/licenses/prosemirror-view.LICENSE) |
| readable-stream | 3.6.2 | MIT | [`readable-stream.LICENSE`](web/public/licenses/readable-stream.LICENSE) |
| readdir-glob | 1.1.3 | Apache-2.0 | [`readdir-glob.LICENSE`](web/public/licenses/readdir-glob.LICENSE) |
| regenerator-runtime | 0.14.1 | MIT | [`regenerator-runtime.LICENSE`](web/public/licenses/regenerator-runtime.LICENSE) |
| rope-sequence | 1.3.4 | MIT | [`rope-sequence.LICENSE`](web/public/licenses/rope-sequence.LICENSE) |
| safe-buffer | 5.2.1 | MIT | [`safe-buffer.LICENSE`](web/public/licenses/safe-buffer.LICENSE) |
| saxes | 6.0.0 | ISC | [`saxes.LICENSE`](web/public/licenses/saxes.LICENSE) |
| scheduler | 0.28.0 | MIT | [`scheduler.LICENSE`](web/public/licenses/scheduler.LICENSE) |
| setimmediate | 1.0.5 | MIT | [`setimmediate.LICENSE`](web/public/licenses/setimmediate.LICENSE) |
| string_decoder | 1.4.0 | MIT | [`string_decoder.LICENSE`](web/public/licenses/string_decoder.LICENSE) |
| tar-stream | 2.2.0 | MIT | [`tar-stream.LICENSE`](web/public/licenses/tar-stream.LICENSE) |
| tiny-emitter | 2.1.0 | MIT | [`tiny-emitter.LICENSE`](web/public/licenses/tiny-emitter.LICENSE) |
| @tiptap/extension-blockquote | 3.35.2 | MIT | [`tiptap-extension-blockquote.LICENSE`](web/public/licenses/tiptap-extension-blockquote.LICENSE) |
| @tiptap/extension-bold | 3.35.2 | MIT | [`tiptap-extension-bold.LICENSE`](web/public/licenses/tiptap-extension-bold.LICENSE) |
| @tiptap/extension-bullet-list | 3.35.2 | MIT | [`tiptap-extension-bullet-list.LICENSE`](web/public/licenses/tiptap-extension-bullet-list.LICENSE) |
| @tiptap/extension-code | 3.35.2 | MIT | [`tiptap-extension-code.LICENSE`](web/public/licenses/tiptap-extension-code.LICENSE) |
| @tiptap/extension-code-block | 3.35.2 | MIT | [`tiptap-extension-code-block.LICENSE`](web/public/licenses/tiptap-extension-code-block.LICENSE) |
| @tiptap/extension-document | 3.35.2 | MIT | [`tiptap-extension-document.LICENSE`](web/public/licenses/tiptap-extension-document.LICENSE) |
| @tiptap/extension-dropcursor | 3.35.2 | MIT | [`tiptap-extension-dropcursor.LICENSE`](web/public/licenses/tiptap-extension-dropcursor.LICENSE) |
| @tiptap/extension-gapcursor | 3.35.2 | MIT | [`tiptap-extension-gapcursor.LICENSE`](web/public/licenses/tiptap-extension-gapcursor.LICENSE) |
| @tiptap/extension-hard-break | 3.35.2 | MIT | [`tiptap-extension-hard-break.LICENSE`](web/public/licenses/tiptap-extension-hard-break.LICENSE) |
| @tiptap/extension-heading | 3.35.2 | MIT | [`tiptap-extension-heading.LICENSE`](web/public/licenses/tiptap-extension-heading.LICENSE) |
| @tiptap/extension-horizontal-rule | 3.35.2 | MIT | [`tiptap-extension-horizontal-rule.LICENSE`](web/public/licenses/tiptap-extension-horizontal-rule.LICENSE) |
| @tiptap/extension-italic | 3.35.2 | MIT | [`tiptap-extension-italic.LICENSE`](web/public/licenses/tiptap-extension-italic.LICENSE) |
| @tiptap/extension-link | 3.35.2 | MIT | [`tiptap-extension-link.LICENSE`](web/public/licenses/tiptap-extension-link.LICENSE) |
| @tiptap/extension-list | 3.35.2 | MIT | [`tiptap-extension-list.LICENSE`](web/public/licenses/tiptap-extension-list.LICENSE) |
| @tiptap/extension-list-item | 3.35.2 | MIT | [`tiptap-extension-list-item.LICENSE`](web/public/licenses/tiptap-extension-list-item.LICENSE) |
| @tiptap/extension-list-keymap | 3.35.2 | MIT | [`tiptap-extension-list-keymap.LICENSE`](web/public/licenses/tiptap-extension-list-keymap.LICENSE) |
| @tiptap/extension-ordered-list | 3.35.2 | MIT | [`tiptap-extension-ordered-list.LICENSE`](web/public/licenses/tiptap-extension-ordered-list.LICENSE) |
| @tiptap/extension-paragraph | 3.35.2 | MIT | [`tiptap-extension-paragraph.LICENSE`](web/public/licenses/tiptap-extension-paragraph.LICENSE) |
| @tiptap/extension-strike | 3.35.2 | MIT | [`tiptap-extension-strike.LICENSE`](web/public/licenses/tiptap-extension-strike.LICENSE) |
| @tiptap/extension-text | 3.35.2 | MIT | [`tiptap-extension-text.LICENSE`](web/public/licenses/tiptap-extension-text.LICENSE) |
| @tiptap/extension-underline | 3.35.2 | MIT | [`tiptap-extension-underline.LICENSE`](web/public/licenses/tiptap-extension-underline.LICENSE) |
| @tiptap/extensions | 3.35.2 | MIT | [`tiptap-extensions.LICENSE`](web/public/licenses/tiptap-extensions.LICENSE) |
| tmp | 0.2.7 | MIT | [`tmp.LICENSE`](web/public/licenses/tmp.LICENSE) |
| tslib | 1.14.1 | 0BSD | [`tslib.LICENSE`](web/public/licenses/tslib.LICENSE) |
| @types/node | 22.20.4 | MIT | [`types-node.LICENSE`](web/public/licenses/types-node.LICENSE) |
| @types/regenerator-runtime | 0.13.8 | MIT | [`types-regenerator-runtime.LICENSE`](web/public/licenses/types-regenerator-runtime.LICENSE) |
| underscore | 1.13.8 | MIT | [`underscore.LICENSE`](web/public/licenses/underscore.LICENSE) |
| undici-types | 6.21.0 | MIT | [`undici-types.LICENSE`](web/public/licenses/undici-types.LICENSE) |
| util-deprecate | 1.0.2 | MIT | [`util-deprecate.LICENSE`](web/public/licenses/util-deprecate.LICENSE) |
| uuid | 8.3.2 | MIT | [`uuid.LICENSE`](web/public/licenses/uuid.LICENSE) |
| w3c-keyname | 2.2.8 | MIT | [`w3c-keyname.LICENSE`](web/public/licenses/w3c-keyname.LICENSE) |
| wrappy | 1.0.2 | ISC | [`wrappy.LICENSE`](web/public/licenses/wrappy.LICENSE) |
| xmlbuilder | 10.1.1 | MIT | [`xmlbuilder.LICENSE`](web/public/licenses/xmlbuilder.LICENSE) |
| xmlchars | 2.2.0 | MIT | [`xmlchars.LICENSE`](web/public/licenses/xmlchars.LICENSE) |
| @xmldom/xmldom | 0.8.15 | MIT | [`xmldom-xmldom.LICENSE`](web/public/licenses/xmldom-xmldom.LICENSE) |
| zip-stream | 4.1.1 | MIT | [`zip-stream.LICENSE`](web/public/licenses/zip-stream.LICENSE) |

## 패키지가 함께 싣는 제3자 자료 (12)

pdfjs-dist 가 대표적이다. cmap·기본 글꼴·wasm·ICC 는 코드가 아니라 런타임이 이름으로 찾아 읽는 자료라 번들러가 손대지 않고 `/pdf-assets/…` 로 그대로 실려 나간다. 각자 제 라이선스가 있다.

| 이름 | 판본 | 라이선스 | 원문 |
| --- | --- | --- | --- |
| @embedpdf/pdfium 에 함께 실린 것: LICENSE.pdfium | 2.15.1 | Apache-2.0 + BSD 계열 (원문에서 짐작) | [`embedpdf-pdfium-pdfium.LICENSE`](web/public/licenses/embedpdf-pdfium-pdfium.LICENSE) |
| jszip 에 함께 실린 것: lib/license_header.js | 3.10.2 | (MIT OR GPL-3.0-or-later) | [`jszip-lib-header.js.LICENSE`](web/public/licenses/jszip-lib-header.js.LICENSE) |
| pdfjs-dist 에 함께 실린 것: cmaps/LICENSE | 6.3.289 | BSD 계열 (원문에서 짐작) | [`pdfjs-dist-cmaps.LICENSE`](web/public/licenses/pdfjs-dist-cmaps.LICENSE) |
| pdfjs-dist 에 함께 실린 것: iccs/LICENSE | 6.3.289 | CC0-1.0 (원문에서 짐작) | [`pdfjs-dist-iccs.LICENSE`](web/public/licenses/pdfjs-dist-iccs.LICENSE) |
| pdfjs-dist 에 함께 실린 것: standard_fonts/LICENSE_FOXIT | 6.3.289 | BSD 계열 (원문에서 짐작) | [`pdfjs-dist-standard_fonts-FOXIT.LICENSE`](web/public/licenses/pdfjs-dist-standard_fonts-FOXIT.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_JBIG2 | 6.3.289 | Apache-2.0 + BSD 계열 (원문에서 짐작) | [`pdfjs-dist-wasm-JBIG2.LICENSE`](web/public/licenses/pdfjs-dist-wasm-JBIG2.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_OPENJPEG | 6.3.289 | BSD 계열 (원문에서 짐작) | [`pdfjs-dist-wasm-OPENJPEG.LICENSE`](web/public/licenses/pdfjs-dist-wasm-OPENJPEG.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_PDFJS_JBIG2 | 6.3.289 | Apache-2.0 (원문에서 짐작) | [`pdfjs-dist-wasm-PDFJS_JBIG2.LICENSE`](web/public/licenses/pdfjs-dist-wasm-PDFJS_JBIG2.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_PDFJS_OPENJPEG | 6.3.289 | BSD 계열 (원문에서 짐작) | [`pdfjs-dist-wasm-PDFJS_OPENJPEG.LICENSE`](web/public/licenses/pdfjs-dist-wasm-PDFJS_OPENJPEG.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_PDFJS_QCMS | 6.3.289 | MIT 계열 (원문에서 짐작) | [`pdfjs-dist-wasm-PDFJS_QCMS.LICENSE`](web/public/licenses/pdfjs-dist-wasm-PDFJS_QCMS.LICENSE) |
| pdfjs-dist 에 함께 실린 것: wasm/LICENSE_QCMS | 6.3.289 | MIT 계열 (원문에서 짐작) | [`pdfjs-dist-wasm-QCMS.LICENSE`](web/public/licenses/pdfjs-dist-wasm-QCMS.LICENSE) |
| @rhwp/core wasm 에 묶인 제3자 구성요소 목록 | 0.8.7 | MIT, Apache-2.0, BSD-3-Clause, ISC 외 | [`rhwp-core-third-party.LICENSE`](web/public/licenses/rhwp-core-third-party.LICENSE) |

## 심는 한글 글꼴 (9)

`web/scripts/fetch_fonts.py` 가 배포할 때 npm 에서 받아 `/fonts/` 로 넣는다. 고지는 글꼴 자신이 제 안에 적어 둔 것에서 뽑았다 — 래퍼 패키지의 LICENSE 는 래퍼의 것이라 글꼴의 고지로 쓸 수 없다.

| 이름 | 판본 | 라이선스 | 원문 |
| --- | --- | --- | --- |
| SIL Open Font License 1.1 (한글 글꼴 8종이 따르는 전문) | 1.1 | OFL-1.1 (원문에서 짐작) | [`font-SIL-OFL-1.1.LICENSE`](web/public/licenses/font-SIL-OFL-1.1.LICENSE) |
| D2Coding — D2Coding | — | OFL-1.1 | [`font-d2coding.LICENSE`](web/public/licenses/font-d2coding.LICENSE) |
| 나눔고딕 — NanumGothic | — | OFL-1.1 | [`font-nanum-gothic.LICENSE`](web/public/licenses/font-nanum-gothic.LICENSE) |
| 나눔고딕 굵게 — NanumGothicBold | — | OFL-1.1 | [`font-nanum-gothic-bold.LICENSE`](web/public/licenses/font-nanum-gothic-bold.LICENSE) |
| 나눔명조 — NanumMyeongjo | — | OFL-1.1 | [`font-nanum-myeongjo.LICENSE`](web/public/licenses/font-nanum-myeongjo.LICENSE) |
| 본고딕 (Noto Sans KR) — Noto Sans KR Regular | — | OFL-1.1 | [`font-noto-sans-kr.LICENSE`](web/public/licenses/font-noto-sans-kr.LICENSE) |
| 본고딕 굵게 — Noto Sans KR Bold | — | OFL-1.1 | [`font-noto-sans-kr-bold.LICENSE`](web/public/licenses/font-noto-sans-kr-bold.LICENSE) |
| 본명조 (Noto Serif KR) — Noto Serif KR Regular | — | OFL-1.1 | [`font-noto-serif-kr.LICENSE`](web/public/licenses/font-noto-serif-kr.LICENSE) |
| 프리텐다드 — Pretendard Regular | — | OFL-1.1 | [`font-pretendard.LICENSE`](web/public/licenses/font-pretendard.LICENSE) |

## 저장소가 직접 담은 제3자 자료 (1)

npm 을 거치지 않고 저장소가 들고 있는 것.

| 이름 | 판본 | 라이선스 | 원문 |
| --- | --- | --- | --- |
| python-hwpx (HWPX 빈 문서 뼈대와 배치 값) | bf40152e5202a55af76f97fe8c2d60eed43f0b00 | Apache-2.0 | [`python-hwpx.LICENSE`](web/public/licenses/python-hwpx.LICENSE) · [`python-hwpx.NOTICE`](web/public/licenses/python-hwpx.NOTICE) |

## 다시 만드는 법

```sh
node web/scripts/gen_licenses.mjs
```

같은 설치본이면 같은 결과가 나온다 (시각을 찍지 않는다). 두 번 돌린 뒤
`git status --short web/public/licenses THIRD-PARTY-NOTICES.md` 가 비어 있어야 한다.

원문을 못 찾으면 이 스크립트는 0 이 아닌 값으로 죽고, `web/scripts/cf_build.sh` 가
거기서 빌드를 세운다. 고지가 빠진 채로 나가는 배포를 막는 것이 그 규칙의 목적이다.
