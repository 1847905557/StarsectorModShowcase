// 图片保持原生懒加载；后台完成的整张图留在同一地址的浏览器缓存里。
export function createPictureQueue(catalog, onApproach) {
  const chapters = new Map();
  const pictures = catalog.map(({ file, bytes, chapters: ids }) => ({
    url: new URL(file, document.baseURI).href,
    bytes,
    ids,
  }));
  const urls = new Set(pictures.map(({ url }) => url));
  const finished = new Set();
  const watched = new WeakSet();
  const nearby = new Set();

  for (const { ids } of pictures) {
    for (const id of ids) {
      if (!chapters.has(id)) {
        chapters.set(id, document.getElementById(id));
      }
    }
  }

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.decodedBodySize > 0 && urls.has(entry.name)) {
        finished.add(entry.name);
      }
    }
  }).observe({ type: "resource", buffered: true });

  const viewport = new IntersectionObserver((entries) => {
    let pending = false;
    for (const { target: img, isIntersecting } of entries) {
      if (!isIntersecting) {
        nearby.delete(img);
        continue;
      }
      img.fetchPriority = "high";
      if (!img.complete) {
        nearby.add(img);
        pending = true;
      }
    }
    if (pending) {
      onApproach();
    }
  }, { rootMargin: "600px 0px" });

  function watch(img) {
    if (watched.has(img)) return;
    watched.add(img);
    if (img.complete && img.naturalWidth) {
      finished.add(img.currentSrc || img.src);
      return;
    }
    viewport.observe(img);
    const unobserve = () => {
      viewport.unobserve(img);
      nearby.delete(img);
    };
    img.addEventListener("load", () => {
      finished.add(img.currentSrc || img.src);
      unobserve();
    }, { once: true });
    img.addEventListener("error", unobserve, { once: true });
  }

  const selector = 'img[loading="lazy"]';
  for (const img of document.querySelectorAll(selector)) {
    watch(img);
  }
  new MutationObserver((mutations) => {
    for (const { addedNodes } of mutations) {
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(selector)) watch(node);
        for (const img of node.querySelectorAll(selector)) {
          watch(img);
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  function next() {
    const pending = new Set();
    for (const img of nearby) {
      if (img.isConnected && !img.complete) {
        pending.add(img.currentSrc || img.src);
      }
    }

    const distances = new Map();
    for (const [id, section] of chapters) {
      const { top, bottom, height } = section.getBoundingClientRect();
      if (height) {
        distances.set(id, Math.max(0, top - innerHeight, -bottom) + (bottom <= 0 ? 100 : 0));
      }
    }

    let candidate;
    let closest = Infinity;
    for (const picture of pictures) {
      if (finished.has(picture.url) || pending.has(picture.url)) continue;
      for (const id of picture.ids) {
        const distance = distances.get(id);
        if (distance !== undefined && distance < closest) {
          candidate = picture;
          closest = distance;
        }
      }
    }
    return candidate;
  }

  return {
    next,
    finish: (url) => finished.add(url),
  };
}
