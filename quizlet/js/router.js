// נתב פשוט מבוסס hash

// המרת תבנית נתיב (למשל "/study/:mode/:id") לביטוי רגולרי + רשימת מפתחות
function compile(pattern) {
  const keys = [];
  const rx = new RegExp(
    '^' +
      pattern.replace(/:[^/]+/g, (m) => {
        keys.push(m.slice(1));
        return '([^/]+)';
      }) +
      '$'
  );
  return { rx, keys };
}

// יצירת נתב: routes = [{ path, view }] ; view מקבל אובייקט params ומרנדר בעצמו
export function createRouter(routes) {
  const compiled = routes.map((r) => ({ ...r, ...compile(r.path) }));

  function handle() {
    const path = location.hash.replace(/^#/, '') || '/';
    window.scrollTo(0, 0);
    for (const r of compiled) {
      const m = path.match(r.rx);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
        r.view(params);
        return;
      }
    }
    // ברירת מחדל — המסלול הראשון (הספרייה)
    compiled[0].view({});
  }

  window.addEventListener('hashchange', handle);
  return { start: handle };
}
