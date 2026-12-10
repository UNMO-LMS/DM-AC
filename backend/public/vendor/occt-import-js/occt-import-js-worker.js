const OCCT_BASE = "/vendor/occt-import-js/";
importScripts(OCCT_BASE + "occt-import-js.js");

onmessage = async function (ev) {
  const moduleOverrides = {
    locateFile: function (path) {
      return OCCT_BASE + path;
    },
  };
  try {
    const occt = await occtimportjs(moduleOverrides);
    const buffer = ev.data.buffer;
    const result = occt.ReadFile(ev.data.format, buffer, ev.data.params);
    postMessage(result);
  } catch (err) {
    postMessage({ error: err && err.message ? err.message : String(err) });
  }
};
