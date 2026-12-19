// 正文 Markdown 的一级标题降为 h2。
// 文章页标题已由 MainCard 渲染为唯一的 <h1>，正文里若再有 # 会形成多个 <h1>，
// 影响搜索引擎对页面主题的判断。只降 h1，不动 h2 以下，避免改变现有文章的标题层级与字号。
// 思路来自 Mamekokwai 的 PR #46（该 PR 与当前 main 冲突，此处按现状重新实现）。
export function rehypeDemoteH1() {
  const walk = (node) => {
    if (node?.tagName === "h1") node.tagName = "h2";
    for (const child of node?.children ?? []) walk(child);
  };
  return (tree) => walk(tree);
}
