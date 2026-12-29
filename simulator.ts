import { Flight, Axes, Craft, clamp, dt, density, rad, names } from "./flight";
import { pilotDisplay } from "./instruments";
import { View } from "./scene";

const style = document.createElement("style");
style.textContent = `:root {
  --ink: #11212e;
  --hot: #ff682c;
  --mut: #96adbe;
  --mono: 'SFMono-Regular',Consolas,'Liberation Mono',monospace;
  --line: #ffffff26;
}

* {
  box-sizing: border-box;
}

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

button:hover,select:hover {
  background-color: #ffffff1c;
}

button:active {
  transform: translateY(1px);
}

:focus-visible {
  outline: 3px solid #ffa15e;
  outline-offset: 2px;
}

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

nav svg {
  width: 19px;
  height: 19px;
  stroke-width: 1.65;
}

nav .on {
  color: white;
  background: #2a3b49;
  border-color: #ffffff1e;
  box-shadow: 0 2px 4px #0003;
}

nav .on svg {
  color: #ff834a;
}

header .group {
  justify-content: flex-end;
}

.square {
  width: 39px;
  padding: 0;
}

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

#pilot{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1}
canvas#view {
  width: 100%;
  height: 100%;
  display: block;
  position: absolute;
  inset: 0;
  z-index: -2;
}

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
}

#data {
  left: 23px;
}

#system {
  right: 23px;
}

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

.tag svg {
  width: 16px;
  height: 16px;
  color: #ff945f;
}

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

.big small {
  font: normal 17px Arial;
  letter-spacing: 0;
  color: #d6e6ef;
}

.rule {
  height: 1px;
  background: #ffffff25;
  margin: 14px 0 0;
}

.resource {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.resource b {
  font-size: 15px;
}

.track {
  height: 6px;
  background: #ffffff21;
  margin: 10px 0 15px;
  border-radius: 3px;
  overflow: hidden;
}

.track i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: #5ce1be;
}

.track i#tbar {
  background: #ff8549;
}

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
  box-shadow: 0 0 8px #62e7bc55;
}

#aux {
  color: #bdd1de;
  font: 12px var(--mono);
  margin-top: 8px;
}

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
  background: #122637db;
  border: 1px solid #ffffff40;
  box-shadow: 0 3px 12px #08172512;
  border-radius: 30px;
  font-size: 13px;
  font-weight: bold;
  white-space: nowrap;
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

#toast:empty {
  display: none;
}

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

.tools button:hover {
  background: #ffffff25;
}

.tools .square {
  width: 34px;
  padding: 0;
}

.tools svg {
  width: 16px;
  height: 16px;
}

#speed {
  font: 600 13px var(--mono);
  padding: 0 3px 0 7px;
}

option {
  background: #132536;
}

#timeTools {
  left: 23px;
}

#viewTools {
  right: 23px;
}

.vline {
  background: #ffffff30;
  width: 1px;
  height: 18px;
}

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
button#sat:hover {
  background: #164f69;
}
button#sat:disabled {
  opacity: 0.45;
  cursor: default;
}

button#go:hover {
  background: #ff935b;
}

#go svg {
  stroke-width: 2.4;
  width: 20px;
  height: 20px;
}

#action,#cut {
  padding: 0 9px;
  gap: 8px;
}

#cut {
  color: #ffc1a8;
}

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

.stickbox {
  display: flex;
  gap: 24px;
  align-items: center;
}

.stickinfo {
  min-width: 96px;
  display: grid;
  gap: 10px;
}

.stickinfo .tag {
  font-size: 10px;
}

.stickinfo strong {
  font: 600 24px/1 var(--mono);
  letter-spacing: -1px;
}

.stickinfo .keys {
  display: flex;
  gap: 5px;
  align-items: center;
  font-size: 11px;
  color: #adc2d2;
}

#rightBox .stickinfo {
  justify-items: end;
}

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

.stick:after {
  transform: rotate(90deg);
}

#lx:after,#rx:before {
  background: #f78b53;
  box-shadow: 0 0 4px #ff823988;
}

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

.knob:after {
  content: '';
  width: 32%;
  height: 32%;
  background: #ff7a40;
  border-radius: 50%;
}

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

#result h2 {
  margin: 0 0 8px;
}

#result p {
  line-height: 1.6;
  color: #c1d6e5;
  margin: 7px 0;
}

.hot {
  background: #ff8347;
  color: #14202a;
}

.hot:hover {
  background: #ff9d66;
}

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

dialog::backdrop {
  background: #06152399;
  backdrop-filter: blur(5px);
}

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

.dhead h2 {
  margin: 0;
  font-size: 21px;
}

article {
  padding: 18px 23px 24px;
  color: #c9dbe6;
  line-height: 1.55;
  user-select: text;
}

article p {
  margin: 0 0 14px;
}

article h3 {
  color: #ff935f;
  margin: 14px 0 5px;
  font-size: 16px;
}

article b {
  color: white;
}

article table {
  font-size: 13px;
  width: 100%;
  border-collapse: collapse;
}

td {
  border-top: 1px solid #ffffff20;
  padding: 7px 0;
}

td:first-child {
  padding-right: 10px;
  color: white;
}

#plot {
  display: block;
  width: 100%;
  margin: 10px 0;
  background: #0b1b27;
  border-radius: 9px;
}

article .group {
  flex-wrap: wrap;
}

[hidden] {
  display: none!important;
}

@media(max-width:1040px) {
  header {
    padding: 0 14px;
  }
  .brand {
    font-size: 19px;
    gap: 6px;
  }
  .brand svg {
    width: 34px;
  }
  nav button {
    padding: 0 8px;
    font-size: 11.5px;
  }
  header .group span {
    display: none;
  }
  header .group button {
    padding: 0;
    width: 38px;
  }
  footer {
    gap: 4vw;
  }
  .stickbox {
    gap: 14px;
  }
  .stickinfo {
    min-width: 77px;
  }
  .panel {
    width: 183px;
    padding: 13px;
  }
  .metric {
    font-size: 12px;
  }
  .metric b {
    font-size: 12px;
  }
}

@media(max-width:810px) {
  .brand span {
    display: none;
  }
  .panel {
    top: 15px;
  }
  #data {
    left: 13px;
  }
  #system {
    right: 13px;
  }
  #timeTools {
    left: 13px;
  }
  #viewTools {
    right: 13px;
  }
  .stickinfo .keys {
    display: none;
  }
  .stickbox {
    flex-direction: column;
    gap: 6px;
  }
  #rightBox {
    flex-direction: column-reverse;
  }
  .stickinfo {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .stickinfo strong {
    font-size: 14px;
  }
  .stick {
    width: 103px;
  }
  footer {
    gap: 6vw;
  }
  nav button {
    font-size: 12px;
    padding: 0 9px;
    gap: 6px;
  }
  .controls {
    width: 246px;
  }
  #status {
    top: 15px;
    gap: 6px;
    font-size: 12px;
    padding: 8px;
  }
  #timer {
    padding-left: 6px;
  }
}

@media(max-width:670px) {
  #app {
    grid-template-rows: 96px 1fr 137px;
    min-height: 560px;
  }
  header {
    grid-template-columns: 1fr auto;
    grid-template-rows: 49px 42px;
    gap: 0 6px;
    padding: 0 10px;
  }
  .brand span {
    display: block;
  }
  .brand svg {
    width: 30px;
  }
  .brand {
    font-size: 18px;
  }
  header .group button {
    height: 33px;
    width: 35px;
  }
  nav {
    grid-row: 2;
    grid-column: 1/-1;
    padding: 3px;
  }
  nav button {
    flex: 1;
    height: 32px;
    padding: 0 3px;
    font-size: 12px;
  }
  nav svg {
    width: 18px;
    height: 18px;
  }
  .panel {
    top: 8px;
    width: 129px;
    border-radius: 10px;
    padding: 10px;
  }
  .metric {
    font-size: 10px;
    margin-top: 7px;
    gap: 3px;
  }
  .metric b,#aux {
    font-size: 10px;
  }
  .tag {
    font-size: 9px;
    gap: 5px;
    letter-spacing: 1px;
  }
  .tag svg {
    height: 13px;
    width: 13px;
  }
  .rule {
    margin-top: 7px;
  }
  .big {
    font-size: 21px;
    margin-top: 5px;
    gap: 4px;
    letter-spacing: -.5px;
  }
  .big small {
    font-size: 12px;
  }
  #system {
    right: 7px;
    width: 126px;
  }
  #data {
    left: 7px;
  }
  #timer {
    display: none;
  }
  #status {
    top: 10px;
    max-width: calc(100% - 272px);
    white-space: normal;
    text-align: center;
    font-size: 10px;
    line-height: 1.25;
    border-radius: 9px;
    padding: 7px;
  }
  #dot {
    display: none;
  }
  .resource b {
    font-size: 11px;
  }
  .track {
    height: 4px;
    margin: 6px 0 9px;
  }
  #mode {
    font-size: 11px;
  }
  #aux {
    margin-top: 5px;
  }
  #toast {
    top: auto;
    bottom: 54px;
    max-width: 90%;
    width: max-content;
    padding: 6px;
    font-size: 11px;
  }
  .tools {
    bottom: 8px;
    padding: 2px;
    gap: 1px;
  }
  #timeTools {
    left: 7px;
  }
  #viewTools {
    right: 7px;
  }
  .tools button {
    padding: 0 7px;
  }
  .tools button span {
    display: none;
  }
  .tools .square {
    width: 31px;
  }
  .tools #speed {
    font-size: 11px;
  }
  footer {
    padding: 0 7px;
    gap: 3vw;
  }
  .stick {
    width: min(24vw,106px);
  }
  .stickinfo {
    gap: 4px;
    min-width: 0;
  }
  .stickinfo .tag {
    font-size: 8px;
    letter-spacing: .4px;
  }
  .stickinfo strong {
    font-size: 11px;
  }
  .controls {
    grid-template-columns: 1fr;
    width: min(40vw,218px);
    gap: 5px;
  }
  button#go {
    font-size: 13px;
    height: 36px;
    padding: 0 6px;
    gap: 5px;
  }
  .controls kbd {
    display: none;
  }
  #action,#cut {
    font-size: 12px;
    height: 30px;
  }
  .controls svg {
    height: 15px;
    width: 15px;
  }
  #result {
    top: 56%;
  }
  .dhead {
    padding: 12px 16px;
  }
  article {
    padding: 13px 17px;
    font-size: 13px;
  }
}

@media(max-width:364px) {
  #status {
    display: none;
  }
  nav svg {
    display: none;
  }
  .stickinfo .tag {
    font-size: 7px;
  }
  footer {
    gap: 2vw;
  }
  .controls {
    width: 38vw;
  }
}

@media(max-height:650px) and (min-width:671px) {
  #app {
    grid-template-rows: 54px 1fr 114px;
    min-height: 420px;
  }
  .stick {
    width: 86px;
  }
  .stickinfo {
    gap: 5px;
  }
  .stickinfo strong {
    font-size: 15px;
  }
  .stickinfo .tag {
    font-size: 9px;
  }
  .panel {
    top: 9px;
    padding: 10px 13px;
  }
  .metric {
    margin-top: 6px;
  }
  .rule {
    margin-top: 7px;
  }
  .big {
    margin-top: 2px;
    font-size: 22px;
  }
  .track {
    margin: 6px 0 8px;
  }
  button#go {
    height: 38px;
  }
  .tools {
    bottom: 8px;
  }
  #status {
    top: 10px;
  }
  #toast {
    top: 49px;
  }
}

/* Read-only source viewer and narrow-screen controls. */
dialog.reader {
  width: min(970px, 96vw);
  max-height: 94dvh;
}
.reader article {
  padding: 16px 22px;
}
.sourceBar, .sourceInfo {
  display: flex;
  align-items: center;
  gap: 10px;
}
.sourceBar select {
  flex: 1;
  min-width: 0;
  font-family: var(--mono);
  text-overflow: ellipsis;
}
.sourceInfo {
  justify-content: space-between;
  margin: 9px 0;
  font: 12px var(--mono);
  color: #a3bed1;
}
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
.sourceHint {
  font-size: 12px;
  color: #a9bfd0;
  padding-top: 9px;
}
@media(max-width:1200px) {
  header .group #source span { display: none; }
  header .group #source { width: 38px; padding: 0; }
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
@media(max-width:365px) {
  header .group button { width: 30px; }
  .brand { font-size: 16px; gap: 3px; }
}

#view{touch-action:none;cursor:grab}
#view:active{cursor:grabbing}
#heading{position:absolute;bottom:24px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:#112332db;border:1px solid #ffffff45;border-radius:11px;padding:10px 14px;font:600 14px var(--mono);pointer-events:none}
#needle{color:var(--hot);fill:currentColor}
#heading:after,#heading:before{content:'';width:32px;height:9px;background:repeating-linear-gradient(90deg,#d1e3f6aa 0 1px,transparent 1px 8px)}
#aux{line-height:1.5}
#camLabel{min-width:35px}
.stickinfo .keys{gap:3px}
.stickinfo .tag{letter-spacing:1px}
.keys kbd{min-width:18px}
#go kbd{color:#4b2817;border-color:#40251055}
select option{background:#172636;color:white}
@media(max-width:1000px){#heading{display:none}.stickinfo .keys{display:none}}
@media(max-width:670px){#data .extra,#aux{display:none}.tools{gap:0}#viewTools button{padding:0 8px}.stickinfo .tag{letter-spacing:0}#rightNum{display:none}.big{font-size:19px}}
@media(max-height:680px){#data .extra,#aux{display:none}}
`;
document.head.append(style);
document.body.insertAdjacentHTML(
  "beforeend",
  `
    <div id="app">
      <header>
        <div class="brand"><svg viewBox="0 0 44 38"><path d="M0 34 19 3h7L8 34Zm13 0L28 9l15 25H32l-4-8h-2l-4 8Z"/><path fill="#fff" d="m0 22 7-11h6L6 22Z"/></svg><span>AetherVectra</span></div>
        <nav aria-label="Aircraft">
          <button data-id="0" class="on" title="Quadcopter (1)"><i data-i="quad"></i>Quad</button>
          <button data-id="1" title="Helicopter (2)"><i data-i="heli"></i>Heli</button>
          <button data-id="2" title="Two-stage rocket (3)"><i data-i="rocket"></i>Rocket</button>
          <button data-id="3" title="Airplane (4)"><i data-i="plane"></i>Plane</button>
          <button data-id="4" title="Airship (5)"><i data-i="airship"></i>Airship</button>
          <button data-id="5" title="Cargo transport (6)"><i data-i="transport"></i>Transport</button>
          <button data-id="6" title="Starship orbital stack (7)"><i data-i="starship"></i>Starship</button>
        </nav>
        <div class="group">
          <button id="wind" class="toggle" title="Toggle wind (G)" aria-label="Wind"><i data-i="wind"></i><span>Wind</span></button>
          <button id="audio" class="toggle square" title="Toggle sound (M)" aria-label="Sound"><i data-i="mute"></i></button>
          <button id="source" title="Source code (C)" aria-label="Source code"><i data-i="source"></i><span>Code</span></button>
          <button id="help" aria-label="Flight guide" title="Flight guide (?)"><i data-i="book"></i><span>Guide</span></button>
        </div>
      </header>
      <main>
        <canvas id="pilot" hidden aria-hidden="true"></canvas>
        <canvas id="view" aria-label="3D view of aircraft above an alpine airfield"></canvas>
        <section class="panel" id="data">
          <div class="tag"><i data-i="mount"></i> Altitude AGL</div>
          <div class="big"><span id="alt">0.0</span><small id="aunit">m</small></div>
          <div class="rule"></div>
          <div class="metric">Vertical<b id="vy"></b></div>
          <div class="metric">Ground<b id="vx"></b></div>
          <div class="metric">Tilt<b id="pitch"></b></div><div class="metric">Heading<b id="hdg"></b></div>
          <div class="rule"></div>
          <div class="metric">Wind<b id="wx"></b></div>
          <div class="metric extra">Density<b id="rho"></b></div>
        </section>
        <div id="status"><i id="dot"></i><span id="statusText">On pad</span><span id="timer">T+ 00:00</span></div>
        <div id="toast" role="status"></div>
        <section class="panel" id="system">
          <div class="resource"><div class="tag" id="resLabel"></div><b id="res"></b></div>
          <div class="track"><i id="bar"></i></div>
          <div class="resource"><div class="tag" id="powerLabel"></div><b id="power"></b></div>
          <div class="track"><i id="tbar"></i></div>
          <div class="rule" style="margin:0 0 11px"></div>
          <div id="mode"></div>
          <div id="aux"></div>
        </section>
        <div id="timeTools" class="tools">
          <button id="pause" class="square" title="Pause or resume (K)" aria-label="Pause or resume"></button>
          <select id="speed" aria-label="Simulation speed" title="Simulation speed">
            <option value=".25">¼×</option>
            <option value=".5">½×</option>
            <option value="1" selected>1×</option>
            <option value="2">2×</option>
            <option value="4">4×</option>
            <option value="8">8×</option>
            <option value="16">16×</option>
          <option value="32">32×</option></select>
          <i class="vline"></i><button id="reset" title="Reset (R)" aria-label="Reset"><i data-i="reset"></i><span>Reset</span></button>
        </div>
        <div id="heading"><i data-i="needle" id="needle"></i><b id="course"></b></div><div id="viewTools" class="tools"><button id="camera" title="Change camera (V)" aria-label="Change camera"><i data-i="camera"></i><span id="camLabel">Orbit</span></button><i class="vline"></i><button id="forces" class="toggle" title="Show force vectors (F)" aria-label="Force vectors"><i data-i="force"></i><span>Forces</span></button><i class="vline"></i><button id="log" title="Flight log (L)" aria-label="Flight log"><i data-i="graph"></i><span>Flight log</span></button></div>
        <div id="result" hidden></div>
      </main>
      <footer>
        <div class="stickbox"><div class="stick" id="lx" role="slider" aria-label="Power" tabindex="0" aria-valuemin="0" aria-valuemax="100"><i class="ticks"></i><div class="knob" id="lk"></div></div>
        <div class="stickinfo"><span class="tag" id="leftLabel">Throttle</span><strong id="leftNum">0%</strong><div class="keys"><kbd>W</kbd><kbd>S</kbd><kbd>Q</kbd><kbd>E</kbd></div></div></div>
        <div class="controls">
          <button id="go"></button>
          <button id="action"></button>
          <button id="cut" title="Zero power (X)">Cut power <kbd>X</kbd></button>
          <button id="sat" hidden title="Deploy satellite into orbit (O)"></button>
        </div>
        <div class="stickbox" id="rightBox"><div class="stickinfo"><span class="tag" id="rightLabel">Roll · Pitch</span><strong id="rightNum">0%</strong><div class="keys"><kbd>A</kbd><kbd>D</kbd><kbd>↑</kbd><kbd>↓</kbd></div></div>
        <div class="stick" id="rx" role="slider" aria-label="Steering" tabindex="0" aria-valuemin="-100" aria-valuemax="100"><i class="ticks"></i><div class="knob" id="rk"></div></div></div>
      </footer>
    </div>
    <dialog id="modal"><div class="dhead"><h2 id="title"></h2><button class="square" id="close" aria-label="Close"><i data-i="close"></i></button></div><article id="body"></article></dialog>
    `,
);
const icons: Record<string, string> = {
  camera: '<path d="M3 6h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="13" r="4"/>',
  needle: '<path d="m12 3 7 17-7-4-7 4z"/>',
  source: '<path d="M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
  quad: '<circle cx="5" cy="5" r="3.5"/><circle cx="19" cy="5" r="3.5"/><circle cx="5" cy="19" r="3.5"/><circle cx="19" cy="19" r="3.5"/><path d="M5 5l14 14M5 19 19 5"/><rect x="9.5" y="8" width="5" height="8" rx="1.5" fill="currentColor"/>',
  heli: '<path d="M2 7l3 5h5l3-3h4q4 1 5 6l-2 2h-9l-3-3-5-1ZM8 5h13M14 5v4M12 17v3m6-3v3M9 20h11l2-1m-6-9v4h5M1 5l3 4M1 9l3-4"/>',
  rocket:
    '<path d="M8.5 16V9Q9 5 12 2q3 3 3.5 7v7zM8.5 11l-4 4v4l4-2m7-6 4 4v4l-4-2M11 19l1 3 1-3"/><circle cx="12" cy="9" r="1.5"/>',
  plane:
    '<path d="M12 2l2 7 8 5v2l-8-2v4l3 2v2l-5-1.5L7 22v-2l3-2v-4l-8 2v-2l8-5z"/>',
  airship:
    '<ellipse cx="11" cy="10" rx="9" ry="5.2"/><path d="M18.5 7.5 22 6v8l-3.5-1.5M8 15.2v2.3h6v-2.3"/>',
  transport:
    '<path d="M2 14h20l-2-3h-5l-4-5H8l2 5H5L3 9H2zM9 14l-1.5 5h3l2-5m5 0l1.5 3"/>',
  starship:
    '<path d="M12 2q4 4 4 10v7l3 2.5H5L8 19v-7q0-6 4-10zM8 14h8M10 19v3m4-3v3"/>',
  satellite:
    '<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M2 10h5v4H2zM17 10h5v4h-5zM7 12h2m6 0h2M12 5v4m-2-4h4"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m-5 0 5-5"/>',
  audio: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2-5M5 16h9a3 3 0 1 1-3 3"/>',
  book: '<path d="M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  mount: '<path d="M2 19 9 7l3 5 4-9 7 16zm11-9 4 2 2-2"/>',
  charge: '<rect x="2" y="6" width="18" height="12" rx="2"/><path d="M23 10v4M6 10v4m4-4v4m4-4v4"/>',
  motor: '<path d="M3 18a10 10 0 1 1 18 0M12 14l5-6"/><circle cx="12" cy="14" r="2"/>',
  tank: '<path d="M4 21V3h10v18M2 21h14M5 10h8m1 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4m4 6h-3V6"/>',
  up: '<path d="M12 17V3m-6 6 6-6 6 6M4 20h16"/>',
  down: '<path d="M12 3v13m6-6-6 6-6-6M4 20h16"/>',
  reset: '<path d="M3 5v6h6M3.2 11a9 9 0 1 1 2 7"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  pause: '<path d="M8 5v14m8 0V5" stroke-width="4"/>',
  play: '<path d="M6 4v16l14-8z" fill="currentColor"/>',
  graph: '<path d="M3 3v17h18M6 15l5-6 4 3 6-7"/>',
  force: '<path d="M5 19 19 5M10 5h9v9M5 7v12h12"/>',
  hold: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  chute: '<path d="M2 11a10 10 0 0 1 20 0H2l10 11 10-11M12 2q-7 5 0 20 7-15 0-20"/>',
};
const $ = (id: string) => document.getElementById(id)!;
const modal = $("modal") as HTMLDialogElement;
const speed = $("speed") as HTMLSelectElement;
const ico = (k: string) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[k] + "</svg>";
document.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => (el.innerHTML = ico(el.dataset.i!)));
const put = (id: string, val: string) => {
  if ($(id).textContent !== val) $(id).textContent = val;
};
function button(id: string, html: string) {
  if ($(id).dataset.last !== html) {
    $(id).innerHTML = html;
    $(id).dataset.last = html;
  }
}
function toggle(id: string, a: boolean) {
  $(id).classList.toggle("on", a);
  $(id).setAttribute("aria-pressed", String(a));
}
const time = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds) % 60].map((x) => String(x).padStart(2, "0")).join(":");
const pct = (x: number) => Math.round(100 * x) + "%";
const fixed = (x: number) => (!Number.isFinite(x) || Math.abs(x) < 0.05 ? "0.0" : x.toFixed(1));
let timeout = 0;
function say(message: string) {
  clearTimeout(timeout);
  put("toast", message);
  timeout = window.setTimeout(() => put("toast", ""), 2300);
}
const view = new View($("view") as HTMLCanvasElement);
let s = new Flight(0),
  pause = false,
  audioOn = false,
  acc = 0,
  prev = 0,
  ticks = 0,
  notices = 0;
let rows: number[][] = [];
const keys = new Set<string>();
const virtual = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
const tabs = document.querySelectorAll<HTMLButtonElement>("nav button");
function release() {
  keys.clear();
  virtual.throttle = virtual.yaw = virtual.pitch = virtual.roll = 0;
}
function reset(id: Craft = s.id) {
  const wind = s.windEnabled;
  s = new Flight(id);
  s.windEnabled = wind;
  prev = acc = ticks = notices = 0;
  rows = [];
  sample();
  pause = false;
  throttleRate = 0;
  release();
  speed.value = "1";
  say("");
  $("result").hidden = true;
  view.reset(id);
  tabs.forEach((el, j) => {
    el.classList.toggle("on", j === id);
    el.setAttribute("aria-pressed", String(j === id));
  });
  hud();
}
tabs.forEach((el, i) => (el.onclick = () => reset(i as Craft)));
const cameras = ["Orbit", "Chase", "Pilot", "Tower"];
$("camera").onclick = () => {
  view.mode = (view.mode + 1) % 4;
  view.zoom = 1;
  view.dirty = true;
  say(cameras[view.mode] + " view" + (!view.mode ? " · drag to rotate" : ""));
};
$("wind").onclick = () => {
  toggle("wind", (s.windEnabled = !s.windEnabled));
  say(s.windEnabled ? "Gusts enabled" : "Wind easing");
};
$("forces").onclick = () => {
  toggle("forces", (view.forces = !view.forces));
  view.dirty = true;
  if (view.forces) say("Orange thrust · Pink weight · Cyan drag");
};
$("reset").onclick = () => reset();
$("pause").onclick = () => {
  if (!s.impact) {
    pause = !pause;
    release();
  }
};
$("go").onclick = () => {
  if (s.impact) return reset();
  if (pause) {
    pause = false;
    return;
  }
  if (s.chute) {
    speed.value = speed.value === "1" ? "16" : "1";
    return;
  }
  s.action();
};
$("action").onclick = () => {
  if (!pause && !s.impact) {
    if (s.chute) $("log").click();
    else s.secondary();
  }
};
$("cut").onclick = () => {
  if (!pause && !s.impact) {
    s.cut();
    say(s.id === 1 ? "Collective lowered" : s.isFixedWing ? "Throttle cut · brakes on" : "Throttle cut");
  }
};
$("sat").onclick = () => {
  if (!pause && !s.impact) s.deploySatellite();
};
speed.onchange = () => speed.blur();
const commands: Record<string, string> = {
  KeyC: "source",
  KeyG: "wind",
  KeyK: "pause",
  KeyR: "reset",
  KeyM: "audio",
  KeyX: "cut",
  KeyF: "forces",
  KeyL: "log",
  Slash: "help",
  KeyT: "go",
  Space: "action",
  KeyV: "camera",
};
const axisKeys = [
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "KeyQ",
  "KeyE",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
];
window.addEventListener("keydown", (e) => {
  if (modal.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.code;
  if (e.target === speed && (k.startsWith("Arrow") || k === "Space")) return;
  if (axisKeys.includes(k)) {
    e.preventDefault();
    keys.add(k);
    return;
  }
  if (k === "Space" || k === "Slash") e.preventDefault();
  if (e.repeat) return;
  if (commands[k]) $(commands[k]).click();
  else if (k === "KeyP" && !pause && !s.impact) s.deploy();
  else if (k === "KeyO" && !pause && !s.impact) s.deploySatellite();
  else if (k === "Equal" || k === "Minus") view.magnify(k === "Equal" ? 0.82 : 1.22);
  else if (/^Digit[1-7]$/.test(k)) reset((+k[5] - 1) as Craft);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", release);
document.addEventListener("visibilitychange", () => {
  release();
  if (document.hidden && !s.impact && (s.airborne || s.auto !== "off" || s.throttle > 0)) pause = true;
  prev = 0;
  audioFrame();
});
// Rate input for throttle lets both physical and virtual sticks spring to centre.
for (const id of ["lx", "rx"]) {
  const el = $(id);
  let pointer = -1;
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const r = el.getBoundingClientRect();
    const dead = (n: number) => Math.sign(n) * clamp((Math.abs(n) - 0.09) / 0.91);
    const x = dead((e.clientX - r.left - r.width / 2) / (0.34 * r.width)),
      y = dead((r.top + r.height / 2 - e.clientY) / (0.34 * r.height));
    if (id === "lx") {
      virtual.throttle = y;
      virtual.yaw = x;
    } else {
      virtual.pitch = y;
      virtual.roll = x;
    }
  }
  el.onpointerdown = (e) => {
    if (pointer < 0) {
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      move(e);
    }
  };
  el.onpointermove = move;
  el.onlostpointercapture =
    el.onpointerup =
    el.onpointercancel =
      (e) => {
        if (e.pointerId !== pointer) return;
        pointer = -1;
        if (id === "lx") virtual.throttle = virtual.yaw = 0;
        else virtual.roll = virtual.pitch = 0;
      };
}
let throttleRate = 0;
let padPressed: boolean[] = [];
function inputs() {
  let pad: Gamepad | undefined;
  try {
    pad =
      Array.from(navigator.getGamepads?.() ?? []).find(
        (p) => p?.connected && p.mapping === "standard",
      ) ?? undefined;
  } catch {}
  const axis = (i: number) => {
    const v = pad?.axes[i] ?? 0;
    return Math.sign(v) * clamp((Math.abs(v) - 0.14) / 0.86);
  };
  const next = pad?.buttons.map((b) => b.pressed) ?? [];
  if (!modal.open)
    ["go", "cut", "action", "camera", "wind", "forces", "", "", "reset", "pause"].forEach((id, i) => {
      if (id && next[i] && !padPressed[i]) $(id).click();
    });
  padPressed = next;
  const key = (k: string) => Number(keys.has(k));
  const limit = (v: number) => clamp(v, -1, 1);
  return {
    throttle: limit(key("KeyW") - key("KeyS") + virtual.throttle - axis(1)),
    yaw: limit(key("KeyE") - key("KeyQ") + virtual.yaw + axis(0)),
    roll: limit(
      key("KeyD") + key("ArrowRight") - key("KeyA") - key("ArrowLeft") + virtual.roll + axis(2),
    ),
    pitch: limit(key("ArrowUp") - key("ArrowDown") + virtual.pitch - axis(3)),
  };
}
window.addEventListener("gamepadconnected", (e) =>
  say(e.gamepad.mapping === "standard" ? "Gamepad connected" : "Use a standard gamepad layout"),
);
window.addEventListener("gamepaddisconnected", () => {
  release();
  if (s.airborne) pause = true;
});
function stick(id: string, x: number, y: number) {
  $(id).style.left = 50 + 31 * x + "%";
  $(id).style.top = 50 - 31 * y + "%";
}
function hud() {
  const id = s.id,
    r = id === 2,
    st = id === 6,
    h = id === 1,
    fw = s.isFixedWing,
    as = id === 4,
    rk = s.isRocketType,
    alt = s.altitude;
  const heading = String((Math.round(s.heading / rad) + 360) % 360).padStart(3, "0") + "°";
  put("alt", fixed(alt > 9999 ? alt / 1000 : alt));
  put("aunit", alt > 9999 ? "km" : "m");
  put("vx", fixed(s.horizontal) + " m/s");
  put("vy", fixed(s.v.y) + " m/s");
  put("hdg", heading);
  put("course", heading);
  $("needle").style.display = "inline-flex";
  $("needle").style.transform = "rotate(" + s.heading + "rad)";
  put("pitch", fixed(s.tilt) + "°");
  put("wx", fixed(s.wind.length()) + " m/s");
  put("rho", density(s.p.y).toFixed(3) + " kg/m³");
  put("timer", "T+ " + time(s.elapsed));
  put("statusText", pause ? "Paused" : s.status);
  button(
    "resLabel",
    ico(rk || h || fw ? "tank" : "charge") +
      (rk ? "Stage " + (s.stage + 1) : h || fw ? "Fuel" : as ? "Helium / Bat" : "Battery"),
  );
  put("res", pct(s.resource));
  $("bar").style.width = pct(s.resource);
  button("powerLabel", ico("motor") + (h ? "Rotor" : fw ? "Prop" : "Thrust"));
  const force = s.thrust.length();
  const maxRef = r
    ? s.stage
      ? 98000
      : 350000
    : st
      ? s.stage
        ? 780000
        : 2600000
      : id === 3
        ? 3450
        : id === 5
          ? 44000
          : as
            ? 24000
            : 46;
  put(
    "power",
    h
      ? Math.round(382 * s.rpm) + " rpm"
      : rk || id === 5
        ? fixed(force / 1000) + " kN"
        : fixed(force) + " N",
  );
  $("tbar").style.width = pct(clamp(h ? s.rpm : fw ? s.throttle : force / maxRef));
  put(
    "mode",
    st
      ? s.satellite
        ? "Sat in LEO"
        : s.landingBurn
          ? "Hover-slam"
          : s.flipping
            ? "Flip burn"
            : s.bellyFlop
              ? "Belly-flop"
              : s.automatic
                ? "Auto orbital"
                : "Manual ship"
      : r
        ? s.satellite
          ? "Sat in LEO"
          : s.chute
            ? s.main
              ? "Main chute"
              : "Drogue"
            : s.automatic
              ? "Auto sequence"
              : "Manual staging"
        : fw
          ? s.flaps
            ? "Flaps down"
            : "Clean wing"
          : as
            ? s.brakes
              ? "Station trim"
              : "Buoyant cruise"
            : h
              ? s.engine
                ? "Governor on"
                : "Engine off"
              : s.acro
                ? "Acro mode"
                : "Stabilized",
  );
  put(
    "aux",
    s.satellite
      ? "LEO " +
        fixed(s.satellite.alt / 1000) +
        " km · " +
        fixed(s.satellite.speed / 1000) +
        " km/s · T " +
        fixed(s.satellite.period / 60) +
        " min"
      : st
        ? "q " + fixed(s.pressure / 1000) + " kPa · M " + fixed(s.mach) + " · Heat " + pct(s.heating)
        : r
          ? "q " + fixed(s.pressure / 1000) + " kPa · M " + fixed(s.mach)
          : fw
            ? "AoA " + fixed(s.aoa / rad) + "° · M " + fixed(s.mach) + " · " + fixed(s.fuel) + " kg"
            : as
              ? fixed(s.power / 1000) + " kW · " + fixed(s.battery / 1000) + " kWh"
              : h
                ? fixed(s.power / 1000) + " kW · " + fixed(s.fuel) + " kg"
                : Math.round(s.power) + " W · " + fixed(s.battery) + " Wh",
  );
  put("leftLabel", h ? "Collective · yaw" : as ? "Buoyancy · yaw" : "Throttle · yaw");
  put("leftNum", pct(s.throttle));
  put("rightNum", pct(clamp(Math.hypot(s.inputs.pitch, s.inputs.roll))));
  $("lx").setAttribute("aria-valuenow", String(Math.round(100 * s.throttle)));
  $("rx").setAttribute("aria-valuenow", String(Math.round(100 * s.inputs.roll)));
  stick("lk", s.inputs.yaw, throttleRate);
  stick("rk", s.inputs.roll, s.inputs.pitch);
  put("camLabel", cameras[view.mode]);
  button("pause", ico(pause ? "play" : "pause"));
  const main = s.impact
    ? "New flight"
    : pause
      ? "Resume"
      : rk
        ? s.chute
          ? speed.value === "1"
            ? "Fast descent"
            : "Normal speed"
          : !s.airborne
            ? st
              ? "Auto Starship"
              : "Auto launch"
            : s.automatic
              ? "Manual sequence"
              : "Auto sequence"
        : fw
          ? s.auto === "hold"
            ? "Approach"
            : s.auto !== "off"
              ? "Take control"
              : s.airborne
                ? "Cruise hold"
                : "Take off"
          : s.auto === "hold"
            ? "Land"
            : s.auto !== "off"
              ? "Take control"
              : s.airborne
                ? "Hover"
                : "Take off";
  button(
    "go",
    ico(
      s.impact
        ? "reset"
        : pause
          ? "play"
          : st
            ? "starship"
            : r
              ? "rocket"
              : s.auto === "hold"
                ? "down"
                : s.airborne
                  ? "hold"
                  : "up",
    ) +
      main +
      " <kbd>T</kbd>",
  );
  const altAction = rk
    ? s.chute
      ? "Flight log"
      : !s.airborne
        ? "Ignite"
        : !s.stage
          ? "Separate"
          : st
            ? s.bellyFlop
              ? "Vertical"
              : "Belly-flop"
            : "Deploy chute"
    : fw
      ? s.flaps
        ? "Flaps up"
        : "Flaps down"
      : as
        ? s.brakes
          ? "Free drift"
          : "Station trim"
        : h
          ? s.engine
            ? "Engine off"
            : "Start engine"
          : s.acro
            ? "Stabilize"
            : "Acro";
  button("action", altAction + " <kbd>Space</kbd>");
  button("cut", (h ? "Lower" : fw ? "Brake / Cut" : "Cut power") + " <kbd>X</kbd>");
  const satBtn = $("sat") as HTMLButtonElement;
  satBtn.hidden = !rk;
  if (rk) {
    satBtn.disabled = !!s.impact || pause || !s.canDeploySat;
    button(
      "sat",
      ico("satellite") +
        (s.satellite
          ? "Satellite in LEO (" + fixed(s.satellite.alt / 1000) + " km)"
          : s.canDeploySat
            ? "Launch satellite <kbd>O</kbd>"
            : "Satellite (stage 2, ≥ 2 km)"),
    );
  }
  for (const id of ["cut", "action"]) ($(id) as HTMLButtonElement).disabled = !!s.impact || pause;
  if (s.events.length > notices) {
    notices = s.events.length;
    say(s.events[notices - 1].text);
  }
  if (s.impact && $("result").hidden) {
    const a = s.impact;
    $("result").hidden = false;
    $("result").innerHTML =
      "<h2>" +
      (a.safe ? "Safe landing" : escapeHtml(a.reason)) +
      "</h2><p>" +
      fixed(a.down) +
      " m/s down · " +
      fixed(a.lateral) +
      " m/s lateral<br>" +
      fixed(a.tilt) +
      "° tilt · " +
      fixed(a.rotation) +
      "°/s spin<br>Peak " +
      fixed(s.peak) +
      " m · Max q " +
      fixed(s.maxQ / 1000) +
      " kPa · " +
      time(s.elapsed) +
      '</p><button id="review">Review log</button> <button id="again" class="hot">New flight</button>';
    $("review").onclick = () => $("log").click();
    $("again").onclick = () => reset();
  }
}

// Web Audio synthesis. No audio files or network requests are needed.
let audioSys: ReturnType<typeof soundSetup> | undefined;

function soundSetup() {
  const ctx = new AudioContext();
  const tone = ctx.createOscillator(),
    vol = ctx.createGain(),
    noise = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain(),
    lfo = ctx.createOscillator(),
    depth = ctx.createGain();
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    data = buffer.getChannelData(0);
  for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1;
  vol.gain.value = gain.gain.value = depth.gain.value = 0;
  tone.type = "triangle";
  tone.connect(vol).connect(ctx.destination);
  noise.buffer = buffer;
  noise.loop = true;
  filter.type = "lowpass";
  noise.connect(filter).connect(gain).connect(ctx.destination);
  lfo.connect(depth).connect(gain.gain);
  lfo.start();
  tone.start();
  noise.start();
  return {
    ctx,
    tone,
    vol,
    gain,
    filter,
    lfo,
    depth,
  };
}
$("audio").onclick = async () => {
  try {
    audioSys ??= soundSetup();
    await audioSys.ctx.resume();
    audioOn = !audioOn;
    toggle("audio", audioOn);
    button("audio", ico(audioOn ? "audio" : "mute"));
    audioFrame();
  } catch {
    say("Audio unavailable in this browser");
  }
};
// Use short gain ramps to avoid audible clicks on pause or power loss.

function audioFrame() {
  if (!audioSys) return;
  const { ctx, tone, vol, gain, filter, lfo, depth } = audioSys,
    t = ctx.currentTime;
  const k = s.id;
  const r =
    k === 0
      ? s.motors.reduce((a, b) => a + b, 0) / 4
      : k === 1
        ? s.rpm
        : k === 2 || k === 6
          ? s.thrust.length() / (s.stageSpecs[s.stage]?.thrust ?? 350000)
        : s.isFixedWing
          ? s.fuel > 0
            ? s.throttle
            : 0
          : s.battery > 0
            ? clamp(Math.abs(s.throttle - 0.5) * 2 + Math.hypot(s.inputs.pitch, s.inputs.roll) * 0.5)
            : 0;
  const a =
    audioOn && !pause && !s.impact && !modal.open && !document.hidden
      ? Math.sqrt(density(s.p.y) / 1.225)
      : 0;
  function set(param: AudioParam, val: number) {
    param.setTargetAtTime(val, t, 0.06);
  }
  const toneVol = [0.06, 0.084, 0, 0.055, 0.04, 0.072, 0][k] ?? 0.04;
  const toneFreq =
    k === 0
      ? 90 + r * 331
      : k === 3
        ? 58 + r * 95
        : k === 4
          ? 70 + r * 80
          : k === 5
            ? 44 + r * 70
            : 25 + 47 * r;
  const noiseVol = [0.08, 0.23, 0.56, 0.14, 0.07, 0.24, 0.68][k] ?? 0.12;
  const slipstream = clamp(s.airspeed / 180, 0, 0.18) * (s.airborne ? 1 : 0);
  set(vol.gain, a * r * toneVol);
  set(tone.frequency, toneFreq);
  set(lfo.frequency, 2 + 11 * r);
  set(gain.gain, a * (r * noiseVol + slipstream + 0.007 * s.wind.length()));
  set(depth.gain, k === 1 ? 0.18 * a * r : 0);
  set(filter.frequency, k === 2 || k === 6 ? 480 + 680 * r : 350 + 528 * r);
}
function panel(title: string, html: string, reader = false) {
  release();
  put("title", title);
  modal.classList.toggle("reader", reader);
  $("body").innerHTML = html;
  modal.showModal();
  modal.scrollTop = 0;
  audioFrame();
}
$("close").onclick = () => modal.close();
modal.onclose = () => {
  release();
  prev = 0;
};
$("help").onclick = () =>
  panel(
    "Flight guide",
    "<p>Choose from 7 vehicles and press <b>T</b> for an assisted flight. Airplanes and the Cargo Transport launch from Runway 36. Starship launches from the orbital complex on the west side with hot-stage separation, belly-flop aero glide, reentry glow, and propulsive flip-and-burn landing. Rockets and Starship can deploy a real orbiting <b>Satellite</b> with live Keplerian telemetry.</p>" +
      "<table>" +
      [
        ["W / S", "Raise or lower throttle, collective, or airship buoyancy"],
        ["Q / E", "Turn left or right (rudder / yaw / nose wheel)"],
        ["↑ / ↓", "Pitch forward or back (elevator)"],
        ["A / D", "Roll left or right (aileron)"],
        ["Space", "Acro, engine governor, flaps, trim, stage, or belly-flop"],
        ["T", "Take off, cruise/hover, approach/land, or auto launch"],
        ["O", "Deploy orbital satellite (Rocket/Starship stage 2, ≥ 2 km)"],
        ["X / P", "Cut power & brake / deploy rocket parachute"],
        ["V", "Orbit, chase, pilot or tower camera"],
        ["Drag / pinch / wheel", "Rotate in Orbit / zoom with wheel or + and −"],
        ["1 – 7", "Quad, Heli, Rocket, Plane, Airship, Transport, Starship"],
        ["K / R", "Pause / reset"],
        ["G / F / M", "Gusts / force vectors / sound"],
        ["L / C / ?", "Flight log / source / guide"],
      ]
        .map(([a, b]) => "<tr><td>" + a + "</td><td>" + b + "</td></tr>")
        .join("") +
      "</table>" +
      "<h3>Orbital Satellite</h3><p>After separating the booster and climbing past 2 km AGL on the Rocket or Starship, click <b>Launch satellite</b> or press <b>O</b>. The payload fairing opens, solar arrays unfold, and Velocity Verlet two-body gravity propagates the orbit (LEO velocity, apoapsis, periapsis, eccentricity, and period).</p>" +
      "<h3>Fixed-Wing & Airship</h3><p>Airplane and Transport use smooth airfoil lift/stall curves with induced drag and wheel brakes on Runway 36/18. Toggle flaps with <b>Space</b> for lower takeoff/landing speeds. The Airship floats on helium buoyancy and steers with twin vectored ducted thrusters.</p><p>Renderer · " +
      (view.renderer.gpu ? "WebGL 2" : "Software 3D") +
      " · Physics 240 Hz</p>",
  );
function save(file: string, body: string) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type: "application/octet-stream" }));
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
$("source").onclick = () => {
  const filesEl = document.getElementById("files");
  const files: Record<string, string> = JSON.parse(filesEl?.textContent || "{}");
  panel(
    "Project source",
    '<div class="sourceBar"><select aria-label="Source file" id="file">' +
      Object.keys(files)
        .map((n) => "<option>" + n + "</option>")
        .join("") +
      '</select><button id="copy">Copy</button><button id="save">Save file</button><button class="hot" id="folder" hidden>Save project</button></div><div class="sourceInfo"><span id="lines"></span><span id="copyResult"></span></div><textarea id="sourceText" readonly spellcheck="false" aria-label="Source code"></textarea><div class="sourceHint">Save all listed files in one folder. See README.md for the build, tests and GitHub steps.</div>',
    true,
  );
  const select = $("file") as HTMLSelectElement,
    box = $("sourceText") as HTMLTextAreaElement;
  function show() {
    box.value = files[select.value];
    box.scrollTop = box.scrollLeft = 0;
    put("lines", box.value.split("\n").length + " lines");
    put("copyResult", "");
  }
  select.onchange = show;
  show();
  $("save").onclick = () => save(select.value, box.value);
  // This command only writes to a user-selected empty folder. Keep individual
  // downloads available on browsers without the File System Access API.
  const picker = (
    window as Window & {
      showDirectoryPicker?: (opts: { mode: "readwrite" }) => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker;
  if (picker) {
    const folder = $("folder") as HTMLButtonElement;
    folder.hidden = false;
    folder.onclick = async () => {
      folder.disabled = true;
      try {
        const dir = await picker.call(window, { mode: "readwrite" });
        for await (const entry of dir.values()) {
          put("copyResult", "Choose an empty folder");
          return;
        }
        for (const [name, source] of Object.entries(files)) {
          const file = await dir.getFileHandle(name, { create: true });
          const writer = await file.createWritable();
          await writer.write(source);
          await writer.close();
        }
        put("copyResult", "Saved project files");
      } catch (e) {
        put(
          "copyResult",
          e instanceof Error && e.name === "AbortError" ? "Cancelled" : "Use Save file instead",
        );
      } finally {
        folder.disabled = false;
      }
    };
  }
  $("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(box.value);
      put("copyResult", "Copied");
    } catch {
      box.select();
      put("copyResult", "Press Ctrl+C or ⌘C");
    }
  };
};
const columns =
  "time_s,altitude_agl_m,east_m,up_m,south_m,vx_ms,vy_ms,vz_ms,heading_deg,tilt_deg,omega_x,omega_y,omega_z,quat_x,quat_y,quat_z,quat_w,throttle,pitch,roll,yaw,thrust_N,drag_N,mass_kg,dynamic_Pa,resource_fraction,wind_x,wind_z,stage,airspeed_ms,pitch_deg,bank_deg,contact_down_ms,contact_lateral_ms,contact_tilt_deg,contact_spin_dps";
function sample() {
  rows.push([
    s.time,
    s.altitude,
    ...s.p.toArray(),
    ...s.v.toArray(),
    (s.heading / rad + 360) % 360,
    s.tilt,
    ...s.w.toArray(),
    ...s.q.toArray(),
    s.throttle,
    s.inputs.pitch,
    s.inputs.roll,
    s.inputs.yaw,
    s.thrust.length(),
    s.drag.length(),
    s.mass,
    s.pressure,
    s.resource,
    s.wind.x,
    s.wind.z,
    s.isRocketType ? s.stage + 1 : 0,
    s.airspeed,
    s.attitude.pitch / rad,
    s.attitude.bank / rad,
    s.impact?.down ?? 0,
    s.impact?.lateral ?? 0,
    s.impact?.tilt ?? 0,
    s.impact?.rotation ?? 0,
  ]);
  if (rows.length > 36000) rows.splice(0, 600);
}
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;",
  );
}
$("log").onclick = () => {
  const startClock = rows[0]?.[0] ?? s.time;
  panel(
    names[s.id] + " · Flight log",
    "<p>Peak <b>" +
      fixed(s.peak) +
      " m</b> above datum · Top speed <b>" +
      fixed(s.maxSpeed) +
      " m/s</b> · Max q <b>" +
      fixed(s.maxQ / 1000) +
      ' kPa</b></p><h3>Altitude above ground</h3><canvas id="plot" width="920" height="260"></canvas><p>' +
      time(startClock) +
      " – " +
      time(s.time) +
      " · " +
      rows.length +
      ' samples</p><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="hot" id="csv">Save CSV</button><button id="runPySim">Run Python 6-DOF sim</button></div><div id="pySimBox" style="margin-top:10px;font-size:13px;color:#b8cbd8"></div><h3>Events since reset</h3><table>' +
      s.events.map((e) => "<tr><td>" + time(e.time) + "</td><td>" + escapeHtml(e.text) + "</td></tr>").join("") +
      "</table>",
  );
  const ctx = ($("plot") as HTMLCanvasElement).getContext("2d")!,
    top = Math.max(1, ...rows.map((r) => r[1]));
  ctx.strokeStyle = "#476070";
  ctx.lineWidth = 1;
  for (let y = 30; y <= 230; y += 50) {
    ctx.beginPath();
    ctx.moveTo(15, y);
    ctx.lineTo(905, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#ff8747";
  ctx.lineWidth = 4;
  ctx.beginPath();
  rows.forEach((r, i) =>
    ctx.lineTo(15 + (890 * i) / Math.max(1, rows.length - 1), 230 - (200 * r[1]) / top),
  );
  ctx.stroke();
  $("csv").onclick = () =>
    save(
      "flight-" + names[s.id] + ".csv",
      columns + "\n" + rows.map((r) => r.map((x) => +x.toFixed(6)).join(",")).join("\n"),
    );
  const pyBtn = $("runPySim") as HTMLButtonElement;
  const pyBox = $("pySimBox");
  pyBtn.onclick = async () => {
    pyBtn.disabled = true;
    pyBox.textContent = "Running Python 3 6-DOF simulation for " + names[s.id] + "…";
    try {
      const qs = new URLSearchParams({
        vehicle: String(s.id),
        wind: s.windEnabled ? "1" : "0",
      });
      const resp = await fetch("/api/simulate?" + qs.toString());
      if (!resp.ok) throw new Error("Python service returned " + resp.status);
      const data = await resp.json();
      const lines = [
        "Python 6-DOF (" + String(data.vehicle) + (s.windEnabled ? ", gusts" : ", calm") + "): ",
        "Peak " + fixed(Number(data.peak_m)) + " m",
        "Max speed " + fixed(Number(data.max_speed_m_s)) + " m/s",
        "Mach " + fixed(Number(data.max_mach)),
        "Max q " + fixed(Number(data.max_q_kpa)) + " kPa",
        "Duration " + fixed(Number(data.elapsed_s)) + " s (" + String(data.samples) + " samples)",
        "Touchdown " +
          fixed(Number(data.touchdown_down_m_s ?? 0)) +
          " m/s · " +
          (data.landing_safe ? "Safe" : String(data.landing_reason || "Flight complete")),
      ];
      if (data.satellite && typeof data.satellite === "object") {
        lines.push(
          "LEO sat " +
            fixed(Number(data.satellite.alt_km)) +
            " km · " +
            fixed(Number(data.satellite.speed_km_s)) +
            " km/s · T " +
            fixed(Number(data.satellite.period_min)) +
            " min",
        );
      }
      pyBox.textContent = lines.join(" · ");
    } catch {
      pyBox.textContent = "Run `python3 physics_sim.py --all` locally or serve via `node server.js`.";
    } finally {
      pyBtn.disabled = false;
    }
  };
};
// Rate changes only the number of fixed integration steps. Bound the catch-up
// window so a suspended browser never fast-forwards through a flight.
let lastHud = 0,
  lastDraw = 0;
function frame(now: number) {
  const a = inputs(),
    timeSlice = prev ? clamp((now - prev) / 1000, 0, 0.38) : 0;
  prev = now;
  const running = !pause && !modal.open && !s.impact && !document.hidden;
  throttleRate = running ? a.throttle : 0;
  if (running) {
    acc += timeSlice * Number(speed.value);
    while (acc >= dt && !s.impact) {
      s.pilot(a, a.throttle);
      s.step(a);
      ticks++;
      acc -= dt;
      if (ticks % 24 === 0 || s.impact) sample();
    }
  }
  if (
    view.dirty ||
    (s.impact && $("result").hidden) ||
    (running && now - lastDraw > (view.renderer.cpu ? 32 : 0))
  ) {
    view.draw(s);
    pilotDisplay($("pilot") as HTMLCanvasElement, s, view.mode === 2);
    lastDraw = now;
  }
  if (now - lastHud > 49 || (s.impact && $("result").hidden)) {
    hud();
    audioFrame();
    lastHud = now;
  }
  requestAnimationFrame(frame);
}
reset(0);
requestAnimationFrame(frame);
