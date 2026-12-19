// Noticias desde el repositorio publico (mapping /gh). No pasa por el Worker.
import { articleFrom, deskFrom, summaries } from "../../shared/newsDesk.js";
import { fetchLast, fetchPublicJson, fetchPublicText } from "./remote.js";

export async function loadDesk() {
  const [last, index] = await Promise.all([fetchLast(), fetchPublicJson("news/index.json")]);
  return deskFrom(last, index);
}

export async function loadArticle(id) {
  if (!/^\d{1,12}$/.test(String(id))) throw new Error("Invalid article id");
  const [html, index] = await Promise.all([fetchPublicText("news/bulletin.html"), fetchPublicJson("news/index.json")]);
  const article = articleFrom(html, String(id));
  if (!article) throw new Error("Article not found");
  const summary = summaries(index, null).find((item) => item.id === String(id));
  article.posted = summary?.posted || 0;
  if (summary?.color) article.color = summary.color;
  return article;
}
