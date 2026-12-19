// 正文标题智能偏移：文章页标题已由 MainCard 渲染为唯一的 <h1>，
// 正文标题应从 h2 起。两种写作习惯都兼容：
// - 正文 # 起手（含 h1）：全部标题整体降一级（h1→h2、h2→h3…，h6 封顶），层级关系不变；
// - 正文 ## 起手（无 h1）：不做任何改动，现有文章层级与字号保持原样。
// 思路来自 Mamekokwai 的 PR #46（该 PR 与当前 main 冲突，此处按现状重新实现）。
export function rehypeDemoteH1() {
  return (tree) => {
    const headings = [];
    const walk = (node) => {
      if (/^h[1-6]$/.test(node?.tagName ?? "")) headings.push(node);
      for (const child of node?.children ?? []) walk(child);
    };
    walk(tree);
    if (!headings.some((node) => node.tagName === "h1")) return;
    for (const node of headings) {
      const level = Math.min(Number(node.tagName[1]) + 1, 6);
      node.tagName = `h${level}`;
    }
  };
}
