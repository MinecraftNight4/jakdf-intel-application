import "./news-desk.css";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { inDiscord } from "./remote.js";
import { scrollbox } from "./ui.js";

const media = (url) => `/api/media?u=${encodeURIComponent(url)}`;
const date = (stamp) => stamp ? new Date(stamp * 1000).toLocaleDateString("en-GB", {timeZone:"UTC"}) : "";
async function request(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`News request failed: ${response.status}`);
  return response.json();
}
function external(url) {
  if (inDiscord()) import("./discord.js").then(({sdk}) => sdk.commands.openExternalLink({url}).catch(() => window.open(url,"_blank","noopener")));
  else window.open(url,"_blank","noopener,noreferrer");
}
function cleanBody(source) {
  const doc = new DOMParser().parseFromString(`<main>${source}</main>`,"text/html");
  const allowed = new Set(["P","BR","STRONG","B","EM","I","H2","H3","UL","OL","LI","BLOCKQUOTE","A","IMG","TABLE","THEAD","TBODY","TR","TH","TD","TIME"]);
  const walk = (parent) => [...parent.childNodes].forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) return;
    if (node.nodeType !== Node.ELEMENT_NODE || !allowed.has(node.tagName)) { node.replaceWith(document.createTextNode(node.textContent || "")); return; }
    const tag = node.tagName, href = node.getAttribute("href"), src = node.getAttribute("src");
    [...node.attributes].forEach((attr) => node.removeAttribute(attr.name));
    if (tag === "A" && href && /^https:\/\//i.test(href)) { node.setAttribute("href",href); node.setAttribute("target","_blank"); node.setAttribute("rel","noopener noreferrer"); }
    if (tag === "IMG") {
      try { const u = new URL(src || ""); if (u.protocol !== "https:" || !["asset.kj8-thegame.com","pbs.twimg.com"].includes(u.hostname)) { node.remove(); return; } node.setAttribute("src",media(src)); node.setAttribute("alt",""); }
      catch { node.remove(); return; }
    }
    walk(node);
  });
  const main = doc.querySelector("main");
  if (!main) return null;
  walk(main);
  return main;
}
function renderArticle(slot, article, back) {
  const content = h("div",{class:"article-content"});
  const body = cleanBody(article.body);
  if (body) content.append(...body.childNodes);
  const official = article.official ? h("button",{class:"btn green",onClick:()=>external(article.official)},"Open official website") : null;
  const reader = h("article",{class:"article-reader"},
    h("div",{class:"article-actions"},h("button",{class:"btn back",onClick:back},"‹ Back to news"),official),
    h("p",{class:"article-category"},article.category),h("h2",{},article.title),
    scrollbox(content,"article-scroll fill"));
  slot.replaceChildren(reader);
}
export async function mountNewsDesk(slot) {
  const data = await request("/api/news-desk");
  if (!slot.isConnected) return;
  const showDesk = () => renderDesk(data);
  const openArticle = async (id) => {
    try { const result = await request(`/api/news-desk?article=${encodeURIComponent(id)}`); if(slot.isConnected) renderArticle(slot,result.article,showDesk); }
    catch(error) { console.warn("No se pudo abrir el artículo:",error); }
  };
  function renderDesk(desk) {
    const root = h("section",{class:"news-desk","data-mode":"carousel"});
    const carousel = h("div",{class:"desk-carousel"});
    const pane = h("div",{class:"desk-articles"},h("div",{class:"desk-heading"},h("b",{},"ARTICLES"),h("small",{},desk.updated || `${desk.articles.length}`)));
    const rows = h("div",{class:"article-list"});
    (desk.articles || []).forEach((article) => {
      const thumb = article.logo ? h("img",{class:"article-thumb",src:media(article.logo),alt:""}) : h("span",{class:"article-thumb empty"},icon("breaking_news_alt_1"));
      rows.append(h("button",{class:"article-row",style:`--stripe:#${article.color}`,onClick:()=>openArticle(article.id)},
        thumb,h("span",{class:"article-copy"},h("b",{},article.title),h("small",{},`${article.type}${article.posted ? ` · ${date(article.posted)}` : ""}`))));
    });
    pane.append(scrollbox(rows,"fill")); root.append(carousel,pane);
    const slides = (desk.slides || []).filter((s)=>!s.expire || s.expire>Date.now()/1000);
    if (!slides.length) carousel.append(h("div",{class:"news empty"},icon("breaking_news_alt_1"),"No news right now"));
    else {
      const track=h("div",{class:"desk-track"}), dots=h("div",{class:"desk-dots"});
      let index=0, timer=0, paused=false;
      const advance=(n)=>{ index=(n+slides.length)%slides.length; track.scrollTo({left:index*track.clientWidth,behavior:"smooth"}); update(); };
      const update=()=>{
        clearTimeout(timer); [...dots.children].forEach((d,i)=>d.classList.toggle("on",i===index));
        [...track.querySelectorAll("video")].forEach((v,i)=>{ if(i===index){v.muted=true;v.play().catch(()=>advance(index+1));} else {v.pause();try{v.currentTime=0;}catch{}} });
        if(!paused && slides.length>1 && !slides[index].video) timer=setTimeout(()=>advance(index+1),8000);
      };
      slides.forEach((s,i)=>{
        let mediaNode;
        if(s.video) mediaNode=h("video",{src:media(s.media),muted:true,playsInline:true,preload:"metadata",onEnded:()=>advance(index+1),onError:()=>{if(index===i)advance(index+1);}});
        else if(s.media) mediaNode=h("img",{src:media(s.media),alt:"",draggable:"false"});
        else mediaNode=h("div",{class:"desk-no-media"},icon("breaking_news_alt_1"));
        track.append(h("button",{class:"desk-slide",onClick:()=>external(s.url),title:s.text},mediaNode,h("span",{class:"desk-caption"},s.text)));
        dots.append(h("button",{class:`desk-dot${i===0?" on":""}`,"aria-label":`News ${i+1}`,onClick:()=>advance(i)}));
      });
      track.addEventListener("scroll",()=>{const n=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));if(n!==index){index=n;update();}},{passive:true});
      carousel.append(track,slides.length>1?h("button",{class:"desk-nav prev","aria-label":"Previous",onClick:()=>advance(index-1)},"‹"):null,
        slides.length>1?h("button",{class:"desk-nav next","aria-label":"Next",onClick:()=>advance(index+1)},"›"):null,slides.length>1?dots:null);
      carousel.addEventListener("pointerenter",()=>{paused=true;clearTimeout(timer);});
      carousel.addEventListener("pointerleave",()=>{paused=false;update();});
      requestAnimationFrame(update);
    }
    const switcher=h("button",{class:"desk-switch",onClick:()=>{
      const mode=root.dataset.mode==="carousel"?"list":"carousel";root.dataset.mode=mode;
      switcher.textContent=mode==="carousel"?"Switch to articles":"Switch to carousel";
    }},"Switch to articles");
    slot.replaceChildren(root,switcher);
  }
  showDesk();
}
