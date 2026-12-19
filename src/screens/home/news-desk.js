import "./news-desk.css";
import { h } from "../../ui/dom.js";
import { icon } from "../../ui/icons.js";
import { trackTool } from "../../core/api.js";
import { inDiscord, remote } from "../../core/remote.js";
import { loadArticle, loadDesk } from "../../core/newsData.js";
import { prefGet, prefSet } from "../../core/prefs.js";
import { dialog, scrollbox } from "../../ui/ui.js";
import { setGameOffline } from "../../ui/outage.js";
import { isArticleSlide } from "../../../shared/newsSlides.js";

const media = (url) => remote(url);
const date = (stamp) => stamp ? new Date(stamp * 1000).toLocaleDateString("en-GB", {timeZone:"UTC"}) : "";
function external(url) {
  if (inDiscord()) import("../../core/discord.js").then(({sdk}) => sdk.commands.openExternalLink({url}).catch(() => window.open(url,"_blank","noopener")));
  else window.open(url,"_blank","noopener,noreferrer");
}
function cleanBody(source) {
  const doc = new DOMParser().parseFromString(`<main>${source}</main>`,"text/html");
  const allowed = new Set(["P","BR","STRONG","B","EM","I","H2","H3","UL","OL","LI","BLOCKQUOTE","A","IMG","TABLE","THEAD","TBODY","TR","TH","TD","TIME"]);
  const walk = (parent) => [...parent.childNodes].forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) return;
    if (node.nodeType !== Node.ELEMENT_NODE || !allowed.has(node.tagName)) { node.replaceWith(document.createTextNode(node.textContent || "")); return; }
    const tag = node.tagName, href = node.getAttribute("href"), src = node.getAttribute("src");
    // rowspan/colspan son necesarios para que las tablas oficiales no queden desalineadas o "cortadas"
    const spans = tag === "TD" || tag === "TH" ? ["colspan","rowspan"].map((name) => [name,node.getAttribute(name)]).filter(([,value]) => /^\d{1,2}$/.test(value || "")) : [];
    [...node.attributes].forEach((attr) => node.removeAttribute(attr.name));
    spans.forEach(([name,value]) => node.setAttribute(name,value));
    if (tag === "A" && href && /^https:\/\//i.test(href)) { node.setAttribute("href",href); node.setAttribute("target","_blank"); node.setAttribute("rel","noopener noreferrer"); }
    if (tag === "IMG") {
      try { const u = new URL(src || ""); if (u.protocol !== "https:" || !["asset.kj8-thegame.com","pbs.twimg.com","video.twimg.com"].includes(u.hostname)) { node.remove(); return; } node.setAttribute("src", media(src)); node.setAttribute("alt",""); }
      catch { node.remove(); return; }
    }
    walk(node);
  });
  const main = doc.querySelector("main");
  if (!main) return null;
  walk(main);
  return main;
}
// ---- Fechas con hora: "yyyy/mm/dd hh:mm ZONA (corto)" en la zona horaria local ----
const SOURCE_OFFSETS = { UTC:0, GMT:0, JST:9 };
const DATE_TIME = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(UTC|GMT|JST)\b/g;   // dd/mm/yyyy hh:mm UTC, como publica la web oficial
function zoneLabel(date) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  if (/^America\/(Argentina\/|Buenos_Aires$|Cordoba$|Jujuy$|Mendoza$|Catamarca$|Rosario$)/.test(zone)) return "ARG";   // Chrome usa el nombre antiguo "America/Buenos_Aires"
  const name = new Intl.DateTimeFormat("en-US",{timeZoneName:"short"}).formatToParts(date).find((part) => part.type === "timeZoneName")?.value || "UTC";
  return name.replace(/^GMT(?=[+-])/,"UTC");
}
function shortSpan(seconds) {
  const abs = Math.abs(seconds);
  const amount = abs < 60 ? "" : abs < 3600 ? `${Math.floor(abs/60)}M` : abs < 86400 ? `${Math.floor(abs/3600)}H` : `${Math.floor(abs/86400)}D`;
  if (!amount) return "Now";
  return seconds < 0 ? `${amount} Ago` : `In ${amount}`;
}
function stampText(ms) {
  const date = new Date(ms);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date).map((part) => [part.type,part.value]));
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute} ${zoneLabel(date)} (${shortSpan((ms - Date.now()) / 1000)})`;
}
function dateNode(ms) {
  return h("time",{class:"article-dt",datetime:new Date(ms).toISOString()},stampText(ms));
}
function localizeDates(root) {
  const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    const text = node.nodeValue || "";
    const pieces = [];
    let last = 0;
    for (const match of text.matchAll(DATE_TIME)) {
      const [all,day,month,year,hour,minute,zone] = match;
      if (+month < 1 || +month > 12 || +day < 1 || +day > 31 || +hour > 23 || +minute > 59) continue;
      pieces.push(text.slice(last,match.index),dateNode(Date.UTC(+year,+month - 1,+day,+hour - SOURCE_OFFSETS[zone],+minute)));
      last = match.index + all.length;
    }
    if (!pieces.length) return;
    pieces.push(text.slice(last));
    node.replaceWith(...pieces);
  });
}
// Si el cuerpo empieza con una imagen sola, esa imagen es el banner de la noticia.
function takeBanner(content) {
  const lead = content.firstElementChild;
  if (!lead) return null;
  if (lead.tagName === "IMG") return lead;
  if (lead.children.length === 1 && lead.firstElementChild.tagName === "IMG" && !lead.textContent.trim()) return lead;
  return null;
}
function renderArticle(article, listColor) {
  const color = [article.color,listColor].map((value) => String(value || "").replace(/^#/,"")).find((value) => /^[0-9a-f]{6}$/i.test(value)) || "2f6f6f";
  const content = h("div",{class:"article-content"});
  const body = cleanBody(article.body);
  if (body) { localizeDates(body); content.append(...body.childNodes); }
  content.querySelectorAll("table").forEach((table) => { const wrap = h("div",{class:"article-table"}); table.replaceWith(wrap); wrap.append(table); });
  const posted = Number(article.posted) || 0;
  const stamp = posted ? h("p",{class:"article-stamp"},article.category ? h("span",{class:"cat"},`${article.category} - `) : null,dateNode(posted * 1000)) : null;
  const top = h("div",{class:"article-top",style:`--article-color:#${color}`},h("div",{class:"article-title"},article.title),stamp);
  const banner = takeBanner(content);
  if (banner) top.append(banner);
  const separator = h("hr",{class:"article-sep"});   // debajo del banner, o del titulo si no hay banner
  const official = article.official ? h("button",{class:"btn green",onClick:()=>external(article.official)},"Open official website") : null;
  dialog(article.title,[top,separator,content],(close)=>[official,h("button",{class:"btn back",onClick:close},"Close")].filter(Boolean),{cls:"article-dialog"});
}
function countdown(seconds) {
  const s=Math.max(0,Math.floor(seconds));
  const d=Math.floor(s/86400), hh=Math.floor((s%86400)/3600), mm=Math.floor((s%3600)/60);
  const pad=(n)=>String(n).padStart(2,"0");
  return d>0 ? `${d}d ${hh}h` : `${pad(hh)}:${pad(mm)}:${pad(s%60)}`;
}
export async function mountNewsDesk(slot) {
  const data = await loadDesk();
  setGameOffline(data.offline);               // fondo amarillo mientras last.json traiga game_offline
  if (!slot.isConnected) return;
  const showDesk = () => renderDesk(data);
  const openArticle = async (id, color) => {
    trackTool("articles");                    // solo "se abrio un articulo": no se envia cual
    try { const article = await loadArticle(id); if (slot.isConnected) renderArticle(article, color); return true; }
    catch (error) { console.warn("No se pudo abrir el artículo:", error); return false; }
  };
  // Noticia del carrusel: si es un articulo oficial se abre su ventana; los tweets (y cualquier fallo) abren el enlace.
  const openSlide = async (slide, desk) => {
    if (!isArticleSlide(slide) || !(await openArticle(slide.id, desk.articles?.find((a) => a.id === slide.id)?.color))) external(slide.url);
  };
  function renderDesk(desk) {
    const mode0 = prefGet("news.mode", "carousel") === "list" ? "list" : "carousel";
    const root = h("section",{class:"news-desk","data-mode":mode0});
    const carousel = h("div",{class:"desk-carousel"});
    const pane = h("div",{class:"desk-articles"},h("div",{class:"desk-heading"},h("b",{},"ARTICLES"),h("small",{},desk.updated || `${desk.articles.length}`)));
    const rows = h("div",{class:"article-list"});
    (desk.articles || []).forEach((article) => {
      const thumb = article.logo ? h("img",{class:"article-thumb",src:media(article.logo),alt:""}) : h("span",{class:"article-thumb empty"},icon("breaking_news_alt_1"));
      const expiry = article.expire ? h("span",{class:"desk-countdown","data-expire":String(article.expire)}) : null;
      rows.append(h("button",{class:"article-row",style:`--stripe:#${article.color}`,onClick:()=>openArticle(article.id,article.color)},
        thumb,h("span",{class:"article-copy"},h("b",{},article.title),h("small",{},`${article.type}${article.posted ? ` · ${date(article.posted)}` : ""}`,expiry))));
    });
    pane.append(scrollbox(rows,"fill")); root.append(carousel,pane);
    const slides = (desk.slides || []).filter((s)=>!s.expire || s.expire>Date.now()/1000);
    if (!slides.length) carousel.append(h("div",{class:"news empty"},icon("breaking_news_alt_1"),"No news right now"));
    else {
      const track=h("div",{class:"desk-track"}), dots=h("div",{class:"desk-dots"});
      let index=0, timer=0, paused=false;
      const slideStates=slides.map(()=>({longText:false,textDone:false,videoDone:false,textDuration:0}));
      const finishIfReady=(i)=>{if(slideStates[i].textDone)advance(i+1);};
      const advance=(n)=>{index=(n+slides.length)%slides.length;track.scrollTo({left:index*track.clientWidth,behavior:"smooth"});update();};
      const update=()=>{
        clearTimeout(timer);
        [...dots.children].forEach((d,i)=>d.classList.toggle("on",i===index));
        [...track.querySelectorAll(".desk-caption-text")].forEach((node,i)=>{node.classList.toggle("is-active",i===index);node.style.animationPlayState=(!paused&&i===index)?"running":"paused";});
        [...track.querySelectorAll("video")].forEach((v,i)=>{
          if(i===index){v.muted=true;v.play().catch(()=>{slideStates[i].videoDone=true;if(!slideStates[i].longText)advance(i+1);else finishIfReady(i);});}
          else{v.pause();try{v.currentTime=0;}catch{}}
        });
        if(paused||slides.length<2)return;
        const state=slideStates[index],slide=slides[index];
        state.textDone=!state.longText;state.videoDone=!slide.video;
        if(state.longText)timer=setTimeout(()=>{state.textDone=true;finishIfReady(index);},state.textDuration);
        else if(!slide.video)timer=setTimeout(()=>advance(index+1),8000);
      };
      slides.forEach((s,i)=>{
        let mediaNode;
        if(s.video) mediaNode=h("video",{src:media(s.media),muted:true,playsInline:true,preload:"metadata",onEnded:()=>{slideStates[i].videoDone=true;if(!slideStates[i].longText&&index===i)advance(i+1);else finishIfReady(i);},onError:()=>{slideStates[i].videoDone=true;if(!slideStates[i].longText&&index===i)advance(i+1);else finishIfReady(i);}});
        else if(s.media) mediaNode=h("img",{src:media(s.media),alt:"",draggable:"false"});
        else mediaNode=h("div",{class:"desk-no-media"},icon("breaking_news_alt_1"));
        const remaining=s.expire?h("span",{class:"desk-countdown","data-expire":String(s.expire)}):null;
        const captionText=h("span",{class:"desk-caption-text"},s.text||"");
        const captionViewport=h("span",{class:"desk-caption-viewport"},captionText);
        track.append(h("button",{class:"desk-slide",onClick:()=>openSlide(s,desk),title:s.text},mediaNode,h("span",{class:"desk-caption"},captionViewport,remaining)));
        dots.append(h("button",{class:`desk-dot${i===0?" on":""}`,"aria-label":`News ${i+1}`,onClick:()=>advance(i)}));
      });
      track.addEventListener("scroll",()=>{const n=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));if(n!==index){index=n;update();}},{passive:true});
      const measureCaptions=()=>{
        [...track.querySelectorAll(".desk-caption-viewport")].forEach((viewport,i)=>{
          const textNode=viewport.querySelector(".desk-caption-text");
          const overflow=Math.ceil(textNode.scrollWidth-viewport.clientWidth);
          const state=slideStates[i];state.longText=overflow>2;
          if(state.longText){state.textDuration=Math.max(1800,Math.ceil((overflow+viewport.clientWidth)/45*1000));textNode.style.setProperty("--desk-shift",String(-overflow)+"px");textNode.style.animationDuration=state.textDuration+"ms";}
        });
        update();
      };
      carousel.append(track,slides.length>1?h("button",{class:"desk-nav prev","aria-label":"Previous",onClick:()=>advance(index-1)},"‹"):null,
        slides.length>1?h("button",{class:"desk-nav next","aria-label":"Next",onClick:()=>advance(index+1)},"›"):null,slides.length>1?dots:null);
      carousel.addEventListener("pointerenter",()=>{paused=true;clearTimeout(timer);});
      carousel.addEventListener("pointerleave",()=>{paused=false;update();});
      requestAnimationFrame(measureCaptions);
    }
    const switcher=h("button",{class:"desk-switch",onClick:()=>{
      const mode=root.dataset.mode==="carousel"?"list":"carousel";root.dataset.mode=mode;
      prefSet("news.mode", mode);
      switcher.textContent=mode==="carousel"?"Switch to articles":"Switch to carousel";
    }},mode0==="carousel"?"Switch to articles":"Switch to carousel");
    slot.replaceChildren(root,switcher);
    const tickCountdowns=()=>{
      const now=Date.now()/1000;
      root.querySelectorAll(".desk-countdown[data-expire]").forEach((node)=>{
        node.textContent=` · ⌛ ${countdown(Number(node.dataset.expire)-now)}`;
      });
    };
    tickCountdowns();
    const countdownClock=setInterval(()=>{
      if(!root.isConnected){clearInterval(countdownClock);return;}
      tickCountdowns();
    },1000);
  }
  showDesk();
}
