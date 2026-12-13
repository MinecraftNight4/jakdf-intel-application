import "./news-desk.css";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { inDiscord } from "./remote.js";
import { dialog, scrollbox } from "./ui.js";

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
function articleTimestamp(stamp) {
  const seconds = Number(stamp) || 0;
  if (!seconds) return null;
  const date = new Date(seconds * 1000);
  const parts = new Intl.DateTimeFormat("en-US", {month:"short",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value || "";
  const month = ({Jan:"Ene",Feb:"Feb",Mar:"Mar",Apr:"Abr",May:"May",Jun:"Jun",Jul:"Jul",Aug:"Ago",Sep:"Sep",Oct:"Oct",Nov:"Nov",Dec:"Dic"})[part("month")] || part("month");
  const absolute = `${month} ${part("day")}, ${part("year")} ${part("hour")}:${part("minute")}`;
  const diff = Math.round((seconds - Date.now()/1000) / 60);
  const relative = diff > 0 ? `In ${diff} min` : diff < 0 ? `${Math.abs(diff)} min ago` : "Now";
  return `${absolute} (${relative})`;
}
function renderArticle(article) {
  const content = h("div",{class:"article-content"});
  const body = cleanBody(article.body);
  if (body) content.append(...body.childNodes);
  const category = h("p",{class:"article-category"},article.category);
  const timestamp = articleTimestamp(article.posted);
  const timeNode = timestamp ? h("p",{class:"article-timestamp"},timestamp) : null;
  const official = article.official ? h("button",{class:"btn green",onClick:()=>external(article.official)},"Open official website") : null;
  dialog(article.title,[category,timeNode,content].filter(Boolean),(close)=>[official,h("button",{class:"btn back",onClick:close},"Close")].filter(Boolean),{cls:"article-dialog"});
}
function countdown(seconds) {
  const s=Math.max(0,Math.floor(seconds));
  const d=Math.floor(s/86400), hh=Math.floor((s%86400)/3600), mm=Math.floor((s%3600)/60);
  const pad=(n)=>String(n).padStart(2,"0");
  return d>0 ? `${d}d ${hh}h` : `${pad(hh)}:${pad(mm)}:${pad(s%60)}`;
}
export async function mountNewsDesk(slot) {
  const data = await request("/api/news-desk");
  if (!slot.isConnected) return;
  const showDesk = () => renderDesk(data);
  const openArticle = async (id) => {
    try { const result = await request(`/api/news-desk?article=${encodeURIComponent(id)}`); if(slot.isConnected) renderArticle(result.article); }
    catch(error) { console.warn("No se pudo abrir el artículo:",error); }
  };
  function renderDesk(desk) {
    const root = h("section",{class:"news-desk","data-mode":"carousel"});
    const carousel = h("div",{class:"desk-carousel"});
    const pane = h("div",{class:"desk-articles"},h("div",{class:"desk-heading"},h("b",{},"ARTICLES"),h("small",{},desk.updated || `${desk.articles.length}`)));
    const rows = h("div",{class:"article-list"});
    (desk.articles || []).forEach((article) => {
      const thumb = article.logo ? h("img",{class:"article-thumb",src:media(article.logo),alt:""}) : h("span",{class:"article-thumb empty"},icon("breaking_news_alt_1"));
      const expiry = article.expire ? h("span",{class:"desk-countdown","data-expire":String(article.expire)}) : null;
      rows.append(h("button",{class:"article-row",style:`--stripe:#${article.color}`,onClick:()=>openArticle(article.id)},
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
        track.append(h("button",{class:"desk-slide",onClick:()=>external(s.url),title:s.text},mediaNode,h("span",{class:"desk-caption"},captionViewport,remaining)));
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
      switcher.textContent=mode==="carousel"?"Switch to articles":"Switch to carousel";
    }},"Switch to articles");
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
