// Stylesheet module for AetherVectra 3D cockpit interface.

export function injectStyles(): void {
  const style = document.createElement("style");
  style.textContent = `:root {
  --ink: #11212e;
  --hot: #ff682c;
  --mut: #96adbe;
  --mono: 'SFMono-Regular',Consolas,'Liberation Mono',monospace;
  --line: #ffffff26;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: #0e1924;
  color: #f8fbff;
  font: 14px Arial,Helvetica,sans-serif;
  user-select: none;
}

button,select {
  font: inherit;
  color: inherit;
  cursor: pointer;
  border: 1px solid var(--line);
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 14px;
  height: 39px;
  white-space: nowrap;
  font-weight: 600;
  font-size: 13px;
  background: #ffffff08;
  transition: background-color .16s,transform .16s;
}

button:hover,select:hover { background-color: #ffffff1c; }
button:active { transform: translateY(1px); }
:focus-visible { outline: 3px solid #ffa15e; outline-offset: 2px; }

svg {
  width: 18px;
  height: 18px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: middle;
}

#app {
  display: grid;
  height: 100vh;
  height: 100dvh;
  min-height: 540px;
  grid-template-rows: 70px 1fr clamp(146px,19vh,184px);
  overflow: hidden;
  transition: grid-template-rows .2s ease;
}

#app.zen {
  grid-template-rows: 0px 1fr 0px;
}

#app.zen header,
#app.zen footer,
#app.zen .panel,
#app.zen #heading,
#app.zen #status {
  opacity: 0;
  pointer-events: none;
}

#app.zen header,
#app.zen footer {
  overflow: hidden;
  border: 0;
  padding: 0;
}

header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 0 1.6%;
  border-bottom: 1px solid #ffffff18;
  z-index: 2;
  background: #101c27;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 22px;
  letter-spacing: -.9px;
  font-weight: 750;
}

.brand svg {
  width: 40px;
  height: 38px;
  stroke: none;
  fill: var(--hot);
}

nav,.group {
  display: flex;
  align-items: center;
  gap: 6px;
}

nav {
  background: #09131c;
  padding: 3px;
  border: 1px solid #ffffff17;
  border-radius: 12px;
  gap: 2px;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
nav::-webkit-scrollbar { display: none; }

nav button {
  border-color: transparent;
  background: transparent;
  color: #b1c3d0;
  height: 36px;
  padding: 0 9px;
  font-size: 12px;
  gap: 4px;
  white-space: nowrap;
}

nav svg { width: 19px; height: 19px; stroke-width: 1.65; }

nav .on {
  color: white;
  background: #2a3b49;
  border-color: #ffffff1e;
  box-shadow: 0 2px 4px #0003;
}

nav .on svg { color: #ff834a; }
header .group { justify-content: flex-end; }
.square { width: 39px; padding: 0; }

.toggle.on {
  background: #344752;
  color: #ff935d;
  border-color: #fa996888;
}

main {
  position: relative;
  min-height: 0;
  isolation: isolate;
  overflow: hidden;
}

#pilot {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: -1;
}

canvas#view {
  width: 100%;
  height: 100%;
  display: block;
  position: absolute;
  inset: 0;
  z-index: -2;
  touch-action: none;
  cursor: grab;
}
#view:active { cursor: grabbing; }

.panel {
  position: absolute;
  top: 22px;
  width: 204px;
  padding: 17px 17px 14px;
  background: linear-gradient(121deg,#142739ed,#142536db);
  border: 1px solid #ffffff36;
  border-radius: 14px;
  color: #f6fbff;
  box-shadow: 0 6px 19px #10233520;
  pointer-events: none;
  transition: opacity .18s ease;
}

#data { left: 23px; }
#system { right: 23px; }

.tag {
  font-size: 10px;
  letter-spacing: 1.5px;
  line-height: 1.2;
  font-weight: 700;
  color: #afc4d3;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  gap: 8px;
}

.tag svg { width: 16px; height: 16px; color: #ff945f; }

.metric {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-top: 13px;
  font-size: 13px;
  color: #c4d4df;
}

.metric b,.resource b {
  color: white;
  font: 600 13px var(--mono);
  letter-spacing: -.4px;
}

.big {
  font: 600 32px/1.15 var(--mono);
  letter-spacing: -1.8px;
  color: white;
  margin-top: 9px;
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.big small { font: normal 17px Arial; letter-spacing: 0; color: #d6e6ef; }
.rule { height: 1px; background: #ffffff25; margin: 14px 0 0; }
.resource { display: flex; justify-content: space-between; align-items: center; }
.resource b { font-size: 15px; }

.track {
  height: 6px;
  background: #ffffff21;
  margin: 10px 0 15px;
  border-radius: 3px;
  overflow: hidden;
}

.track i { display: block; height: 100%; border-radius: 3px; background: #5ce1be; }
.track i#tbar { background: #ff8549; }

#mode {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: bold;
  margin-top: 1px;
  color: #fff;
}

#mode:before,#dot {
  content: '';
  display: inline-block;
  width: 7px;
  height: 7px;
  background: #62e7bc;
  border-radius: 50%;
}

#aux { color: #bdd1de; font: 12px var(--mono); margin-top: 8px; line-height: 1.5; }

#status {
  display: flex;
  align-items: center;
  gap: 10px;
  position: absolute;
  top: 22px;
  left: 50%;
  transform: translateX(-50%);
  padding: 10px 15px;
  color: #fff;
  background: #122637e6;
  border: 1px solid #ffffff40;
  box-shadow: 0 3px 12px #08172512;
  border-radius: 30px;
  font-size: 13px;
  font-weight: bold;
  white-space: nowrap;
  transition: opacity .18s ease;
}

#timer {
  font: 12px var(--mono);
  color: #d4e4ef;
  border-left: 1px solid #ffffff40;
  padding-left: 11px;
  margin-left: 2px;
}

#toast {
  position: absolute;
  top: 72px;
  left: 50%;
  transform: translateX(-50%);
  background: #132632ed;
  padding: 9px 14px;
  border-radius: 8px;
  font-weight: 600;
  font-size: 13px;
  max-width: 48%;
  text-align: center;
  pointer-events: none;
}
#toast:empty { display: none; }

.tools {
  position: absolute;
  bottom: 17px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 11px;
  background: #10202fee;
  box-shadow: 0 3px 8px #0001;
  border: 1px solid #ffffff35;
}

.tools button,.tools select {
  background: transparent;
  border: 0;
  height: 32px;
  border-radius: 6px;
  font: 600 12px Arial;
  padding: 0 11px;
}

.tools button:hover { background: #ffffff25; }
.tools .square { width: 34px; padding: 0; }
.tools svg { width: 16px; height: 16px; }
#speed { font: 600 13px var(--mono); padding: 0 3px 0 7px; }
option { background: #132536; color: white; }
#timeTools { left: 23px; }
#viewTools { right: 23px; }
.vline { background: #ffffff30; width: 1px; height: 18px; }

footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(32px,6vw,110px);
  border-top: 1px solid #ffffff30;
  background: linear-gradient(178deg,#1a2a37,#0e1924 85%);
  padding: 0 14px;
}

.controls {
  display: grid;
  gap: 8px;
  grid-template-columns: 1.25fr 1fr;
  width: clamp(275px,26vw,368px);
}

button#go {
  grid-column: 1/-1;
  font-size: 15px;
  height: 44px;
  color: #151e27;
  background: #ff7a3d;
  border-color: #ff9969;
  box-shadow: inset 0 -2px 0 #0001,0 3px 14px #0002;
}

button#sat {
  grid-column: 1/-1;
  height: 34px;
  font-size: 12.5px;
  color: #bff5ff;
  background: #10394d;
  border-color: #46c8e877;
}
button#sat:hover { background: #164f69; }
button#sat:disabled { opacity: 0.45; cursor: default; }
button#go:hover { background: #ff935b; }
#go svg { stroke-width: 2.4; width: 20px; height: 20px; }
#action,#cut { padding: 0 9px; gap: 8px; }
#cut { color: #ffc1a8; }

kbd {
  color: #cddce7;
  font: 600 11px var(--mono);
  display: inline-flex;
  min-width: 21px;
  height: 21px;
  align-items: center;
  justify-content: center;
  padding: 0 5px;
  background: #ffffff09;
  border: 1px solid #ffffff38;
  box-shadow: 0 1px 0 #0005;
  border-radius: 5px;
}

.stickbox { display: flex; gap: 24px; align-items: center; }
.stickinfo { min-width: 96px; display: grid; gap: 10px; }
.stickinfo .tag { font-size: 10px; letter-spacing: 1px; }
.stickinfo strong { font: 600 24px/1 var(--mono); letter-spacing: -1px; }
.stickinfo .keys { display: flex; gap: 3px; align-items: center; font-size: 11px; color: #adc2d2; }
#rightBox .stickinfo { justify-items: end; }

.stick {
  position: relative;
  width: clamp(112px,15vh,142px);
  aspect-ratio: 1;
  border-radius: 50%;
  touch-action: none;
  cursor: grab;
  border: 1px solid #617380;
  background: radial-gradient(circle,#1c3040 0,#14222e 53%,#07121c 65%,#2d3f4e 66%,#1e303e);
  box-shadow: 0 4px 8px #0004,inset 0 1px 1px #ffffff20;
}

.stick:before,.stick:after {
  position: absolute;
  content: '';
  left: 12%;
  top: calc(50% - .5px);
  width: 76%;
  height: 1px;
  background: #688091;
}
.stick:after { transform: rotate(90deg); }
#lx:after,#rx:before { background: #f78b53; }

.ticks {
  position: absolute;
  inset: 4%;
  border-radius: 50%;
  background: repeating-conic-gradient(#afbcc996 0deg 1.1deg,transparent 1.1deg 15deg);
  mask: radial-gradient(transparent 61%,black 62%,black 66%,transparent 67%);
}

.knob {
  position: absolute;
  width: 29%;
  aspect-ratio: 1;
  transform: translate(-50%,-50%);
  left: 50%;
  top: 50%;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 45%,#374a5b 0%,#182a38 42%,#758593 45%,#203343 47%,#0b1621 65%);
  z-index: 1;
  border: 2px solid #a7bbc9;
  box-shadow: 0 4px 5px #0009;
  display: grid;
  place-items: center;
}
.knob:after { content: ''; width: 32%; height: 32%; background: #ff7a40; border-radius: 50%; }

#result {
  position: absolute;
  top: 45%;
  left: 50%;
  transform: translate(-50%,-50%);
  background: #102231f5;
  border: 1px solid #ffffff4d;
  border-radius: 15px;
  text-align: center;
  padding: 20px;
  width: min(310px,90%);
  box-shadow: 0 6px 25px #03122133;
}
#result h2 { margin: 0 0 8px; }
#result p { line-height: 1.6; color: #c1d6e5; margin: 7px 0; }
.hot { background: #ff8347; color: #14202a; }
.hot:hover { background: #ff9d66; }

dialog {
  background: #142534;
  border: 1px solid #405666;
  border-radius: 17px;
  width: min(630px,96%);
  color: #f8fbff;
  padding: 0;
  max-height: 88dvh;
  box-shadow: 0 10px 60px #0006;
}
dialog::backdrop { background: #06152399; }

.dhead {
  padding: 17px 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  background: #142534;
  z-index: 1;
  border-bottom: 1px solid #ffffff24;
}
.dhead h2 { margin: 0; font-size: 21px; }

article { padding: 18px 23px 24px; color: #c9dbe6; line-height: 1.55; user-select: text; }
article p { margin: 0 0 14px; }
article h3 { color: #ff935f; margin: 14px 0 5px; font-size: 16px; }
article b { color: white; }
article table { font-size: 13px; width: 100%; border-collapse: collapse; }
td { border-top: 1px solid #ffffff20; padding: 7px 0; }
td:first-child { padding-right: 10px; color: white; }
#plot { display: block; width: 100%; margin: 10px 0; background: #0b1b27; border-radius: 9px; }
article .group { flex-wrap: wrap; }
[hidden] { display: none !important; }

dialog.reader { width: min(970px, 96vw); max-height: 94dvh; }
.reader article { padding: 16px 22px; }
.sourceBar, .sourceInfo { display: flex; align-items: center; gap: 10px; }
.sourceBar select { flex: 1; min-width: 0; font-family: var(--mono); text-overflow: ellipsis; }
.sourceInfo { justify-content: space-between; margin: 9px 0; font: 12px var(--mono); color: #a3bed1; }
#copyResult { color: #72dfbc; }
#sourceText {
  display: block;
  resize: none;
  width: 100%;
  height: clamp(125px, 54vh, 640px);
  font: 13px/1.65 var(--mono);
  color: #d5eaf6;
  background: #09161f;
  tab-size: 2;
  border: 1px solid #375061;
  border-radius: 9px;
  padding: 15px;
  user-select: text;
  white-space: pre;
  overflow: auto;
}
.sourceHint { font-size: 12px; color: #a9bfd0; padding-top: 9px; }

#heading {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  background: #112332e6;
  border: 1px solid #ffffff45;
  border-radius: 11px;
  padding: 10px 14px;
  font: 600 14px var(--mono);
  pointer-events: none;
  transition: opacity .18s ease;
}
#needle { color: var(--hot); fill: currentColor; }
#heading:after,#heading:before {
  content: '';
  width: 32px;
  height: 9px;
  background: repeating-linear-gradient(90deg,#d1e3f6aa 0 1px,transparent 1px 8px);
}
#camLabel { min-width: 35px; }
.keys kbd { min-width: 18px; }
#go kbd { color: #4b2817; border-color: #40251055; }

@media(max-width:1200px) {
  header .group #source span { display: none; }
  header .group #source { width: 38px; padding: 0; }
}
@media(max-width:1040px) {
  header { padding: 0 14px; }
  .brand { font-size: 19px; gap: 6px; }
  .brand svg { width: 34px; }
  nav button { padding: 0 8px; font-size: 11.5px; }
  header .group span { display: none; }
  header .group button { padding: 0; width: 38px; }
  footer { gap: 4vw; }
  .stickbox { gap: 14px; }
  .stickinfo { min-width: 77px; }
  .panel { width: 183px; padding: 13px; }
  .metric, .metric b { font-size: 12px; }
}
@media(max-width:1000px){ #heading { display: none; } .stickinfo .keys { display: none; } }
@media(max-width:810px) {
  .brand span { display: none; }
  .panel { top: 15px; }
  #data { left: 13px; }
  #system { right: 13px; }
  #timeTools { left: 13px; }
  #viewTools { right: 13px; }
  .stickinfo .keys { display: none; }
  .stickbox { flex-direction: column; gap: 6px; }
  #rightBox { flex-direction: column-reverse; }
  .stickinfo { display: flex; align-items: center; gap: 5px; }
  .stickinfo strong { font-size: 14px; }
  .stick { width: 103px; }
  footer { gap: 6vw; }
  nav button { font-size: 12px; padding: 0 9px; gap: 6px; }
  .controls { width: 246px; }
  #status { top: 15px; gap: 6px; font-size: 12px; padding: 8px; }
  #timer { padding-left: 6px; }
}
@media(max-width:700px) {
  .sourceBar { flex-wrap: wrap; }
  .sourceBar select { flex-basis: 100%; width: 100%; }
  .sourceBar button { flex: 1; height: 34px; }
  .reader article { padding: 12px; }
  #sourceText { padding: 10px; height: 46dvh; font-size: 12px; }
  header .group { gap: 4px; }
  header .group #source { width: 32px; }
}
@media(max-width:670px) {
  #app { grid-template-rows: 96px 1fr 137px; min-height: 560px; }
  header { grid-template-columns: 1fr auto; grid-template-rows: 49px 42px; gap: 0 6px; padding: 0 10px; }
  .brand span { display: block; }
  .brand svg { width: 30px; }
  .brand { font-size: 18px; }
  header .group button { height: 33px; width: 35px; }
  nav { grid-row: 2; grid-column: 1/-1; padding: 3px; }
  nav button { flex: 1; height: 32px; padding: 0 3px; font-size: 12px; }
  nav svg { width: 18px; height: 18px; }
  .panel { top: 8px; width: 129px; border-radius: 10px; padding: 10px; }
  .metric { font-size: 10px; margin-top: 7px; gap: 3px; }
  .metric b,#aux { font-size: 10px; }
  .tag { font-size: 9px; gap: 5px; letter-spacing: 1px; }
  .tag svg { height: 13px; width: 13px; }
  .rule { margin-top: 7px; }
  .big { font-size: 19px; margin-top: 5px; gap: 4px; letter-spacing: -.5px; }
  .big small { font-size: 12px; }
  #system { right: 7px; width: 126px; }
  #data { left: 7px; }
  #timer { display: none; }
  #status { top: 10px; max-width: calc(100% - 272px); white-space: normal; text-align: center; font-size: 10px; line-height: 1.25; border-radius: 9px; padding: 7px; }
  #dot { display: none; }
  .resource b { font-size: 11px; }
  .track { height: 4px; margin: 6px 0 9px; }
  #mode { font-size: 11px; }
  #aux { margin-top: 5px; }
  #toast { top: auto; bottom: 54px; max-width: 90%; width: max-content; padding: 6px; font-size: 11px; }
  .tools { bottom: 8px; padding: 2px; gap: 0; }
  #timeTools { left: 7px; }
  #viewTools { right: 7px; }
  .tools button { padding: 0 8px; }
  .tools button span { display: none; }
  .tools .square { width: 31px; }
  .tools #speed { font-size: 11px; }
  footer { padding: 0 7px; gap: 3vw; }
  .stick { width: min(24vw,106px); }
  .stickinfo { gap: 4px; min-width: 0; }
  .stickinfo .tag { font-size: 8px; letter-spacing: 0; }
  .stickinfo strong { font-size: 11px; }
  .controls { grid-template-columns: 1fr; width: min(40vw,218px); gap: 5px; }
  button#go { font-size: 13px; height: 36px; padding: 0 6px; gap: 5px; }
  .controls kbd { display: none; }
  #action,#cut { font-size: 12px; height: 30px; }
  .controls svg { height: 15px; width: 15px; }
  #result { top: 56%; }
  .dhead { padding: 12px 16px; }
  article { padding: 13px 17px; font-size: 13px; }
  #data .extra,#aux,#rightNum { display: none; }
}
@media(max-width:365px) {
  #status { display: none; }
  nav svg { display: none; }
  .stickinfo .tag { font-size: 7px; }
  footer { gap: 2vw; }
  .controls { width: 38vw; }
  header .group button { width: 30px; }
  .brand { font-size: 16px; gap: 3px; }
}
@media(max-height:680px) { #data .extra,#aux { display: none; } }
@media(max-height:650px) and (min-width:671px) {
  #app { grid-template-rows: 54px 1fr 114px; min-height: 420px; }
  .stick { width: 86px; }
  .stickinfo { gap: 5px; }
  .stickinfo strong { font-size: 15px; }
  .stickinfo .tag { font-size: 9px; }
  .panel { top: 9px; padding: 10px 13px; }
  .metric { margin-top: 6px; }
  .rule { margin-top: 7px; }
  .big { margin-top: 2px; font-size: 22px; }
  .track { margin: 6px 0 8px; }
  button#go { height: 38px; }
  .tools { bottom: 8px; }
  #status { top: 10px; }
  #toast { top: 49px; }
}
`;
  document.head.append(style);
}
