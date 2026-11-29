const t=globalThis,e=t.ShadowRoot&&(void 0===t.ShadyCSS||t.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,i=Symbol(),s=new WeakMap;let r=class{constructor(t,e,s){if(this._$cssResult$=!0,s!==i)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=t,this.t=e}get styleSheet(){let t=this.o;const i=this.t;if(e&&void 0===t){const e=void 0!==i&&1===i.length;e&&(t=s.get(i)),void 0===t&&((this.o=t=new CSSStyleSheet).replaceSync(this.cssText),e&&s.set(i,t))}return t}toString(){return this.cssText}};const n=e?t=>t:t=>t instanceof CSSStyleSheet?(t=>{let e="";for(const i of t.cssRules)e+=i.cssText;return(t=>new r("string"==typeof t?t:t+"",void 0,i))(e)})(t):t,{is:o,defineProperty:a,getOwnPropertyDescriptor:l,getOwnPropertyNames:c,getOwnPropertySymbols:d,getPrototypeOf:h}=Object,p=globalThis,u=p.trustedTypes,m=u?u.emptyScript:"",g=p.reactiveElementPolyfillSupport,_=(t,e)=>t,f={toAttribute(t,e){switch(e){case Boolean:t=t?m:null;break;case Object:case Array:t=null==t?t:JSON.stringify(t)}return t},fromAttribute(t,e){let i=t;switch(e){case Boolean:i=null!==t;break;case Number:i=null===t?null:Number(t);break;case Object:case Array:try{i=JSON.parse(t)}catch(t){i=null}}return i}},v=(t,e)=>!o(t,e),$={attribute:!0,type:String,converter:f,reflect:!1,useDefault:!1,hasChanged:v};Symbol.metadata??=Symbol("metadata"),p.litPropertyMetadata??=new WeakMap;let b=class extends HTMLElement{static addInitializer(t){this._$Ei(),(this.l??=[]).push(t)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(t,e=$){if(e.state&&(e.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(t)&&((e=Object.create(e)).wrapped=!0),this.elementProperties.set(t,e),!e.noAccessor){const i=Symbol(),s=this.getPropertyDescriptor(t,i,e);void 0!==s&&a(this.prototype,t,s)}}static getPropertyDescriptor(t,e,i){const{get:s,set:r}=l(this.prototype,t)??{get(){return this[e]},set(t){this[e]=t}};return{get:s,set(e){const n=s?.call(this);r?.call(this,e),this.requestUpdate(t,n,i)},configurable:!0,enumerable:!0}}static getPropertyOptions(t){return this.elementProperties.get(t)??$}static _$Ei(){if(this.hasOwnProperty(_("elementProperties")))return;const t=h(this);t.finalize(),void 0!==t.l&&(this.l=[...t.l]),this.elementProperties=new Map(t.elementProperties)}static finalize(){if(this.hasOwnProperty(_("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(_("properties"))){const t=this.properties,e=[...c(t),...d(t)];for(const i of e)this.createProperty(i,t[i])}const t=this[Symbol.metadata];if(null!==t){const e=litPropertyMetadata.get(t);if(void 0!==e)for(const[t,i]of e)this.elementProperties.set(t,i)}this._$Eh=new Map;for(const[t,e]of this.elementProperties){const i=this._$Eu(t,e);void 0!==i&&this._$Eh.set(i,t)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(t){const e=[];if(Array.isArray(t)){const i=new Set(t.flat(1/0).reverse());for(const t of i)e.unshift(n(t))}else void 0!==t&&e.push(n(t));return e}static _$Eu(t,e){const i=e.attribute;return!1===i?void 0:"string"==typeof i?i:"string"==typeof t?t.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(t=>this.enableUpdating=t),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(t=>t(this))}addController(t){(this._$EO??=new Set).add(t),void 0!==this.renderRoot&&this.isConnected&&t.hostConnected?.()}removeController(t){this._$EO?.delete(t)}_$E_(){const t=new Map,e=this.constructor.elementProperties;for(const i of e.keys())this.hasOwnProperty(i)&&(t.set(i,this[i]),delete this[i]);t.size>0&&(this._$Ep=t)}createRenderRoot(){const i=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return((i,s)=>{if(e)i.adoptedStyleSheets=s.map(t=>t instanceof CSSStyleSheet?t:t.styleSheet);else for(const e of s){const s=document.createElement("style"),r=t.litNonce;void 0!==r&&s.setAttribute("nonce",r),s.textContent=e.cssText,i.appendChild(s)}})(i,this.constructor.elementStyles),i}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(t=>t.hostConnected?.())}enableUpdating(t){}disconnectedCallback(){this._$EO?.forEach(t=>t.hostDisconnected?.())}attributeChangedCallback(t,e,i){this._$AK(t,i)}_$ET(t,e){const i=this.constructor.elementProperties.get(t),s=this.constructor._$Eu(t,i);if(void 0!==s&&!0===i.reflect){const r=(void 0!==i.converter?.toAttribute?i.converter:f).toAttribute(e,i.type);this._$Em=t,null==r?this.removeAttribute(s):this.setAttribute(s,r),this._$Em=null}}_$AK(t,e){const i=this.constructor,s=i._$Eh.get(t);if(void 0!==s&&this._$Em!==s){const t=i.getPropertyOptions(s),r="function"==typeof t.converter?{fromAttribute:t.converter}:void 0!==t.converter?.fromAttribute?t.converter:f;this._$Em=s;const n=r.fromAttribute(e,t.type);this[s]=n??this._$Ej?.get(s)??n,this._$Em=null}}requestUpdate(t,e,i,s=!1,r){if(void 0!==t){const n=this.constructor;if(!1===s&&(r=this[t]),i??=n.getPropertyOptions(t),!((i.hasChanged??v)(r,e)||i.useDefault&&i.reflect&&r===this._$Ej?.get(t)&&!this.hasAttribute(n._$Eu(t,i))))return;this.C(t,e,i)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(t,e,{useDefault:i,reflect:s,wrapped:r},n){i&&!(this._$Ej??=new Map).has(t)&&(this._$Ej.set(t,n??e??this[t]),!0!==r||void 0!==n)||(this._$AL.has(t)||(this.hasUpdated||i||(e=void 0),this._$AL.set(t,e)),!0===s&&this._$Em!==t&&(this._$Eq??=new Set).add(t))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(t){Promise.reject(t)}const t=this.scheduleUpdate();return null!=t&&await t,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(const[t,e]of this._$Ep)this[t]=e;this._$Ep=void 0}const t=this.constructor.elementProperties;if(t.size>0)for(const[e,i]of t){const{wrapped:t}=i,s=this[e];!0!==t||this._$AL.has(e)||void 0===s||this.C(e,void 0,i,s)}}let t=!1;const e=this._$AL;try{t=this.shouldUpdate(e),t?(this.willUpdate(e),this._$EO?.forEach(t=>t.hostUpdate?.()),this.update(e)):this._$EM()}catch(e){throw t=!1,this._$EM(),e}t&&this._$AE(e)}willUpdate(t){}_$AE(t){this._$EO?.forEach(t=>t.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(t)),this.updated(t)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(t){return!0}update(t){this._$Eq&&=this._$Eq.forEach(t=>this._$ET(t,this[t])),this._$EM()}updated(t){}firstUpdated(t){}};b.elementStyles=[],b.shadowRootOptions={mode:"open"},b[_("elementProperties")]=new Map,b[_("finalized")]=new Map,g?.({ReactiveElement:b}),(p.reactiveElementVersions??=[]).push("2.1.2");const y=globalThis,x=t=>t,A=y.trustedTypes,w=A?A.createPolicy("lit-html",{createHTML:t=>t}):void 0,E="$lit$",S=`lit$${Math.random().toFixed(9).slice(2)}$`,C="?"+S,P=`<${C}>`,k=document,M=()=>k.createComment(""),U=t=>null===t||"object"!=typeof t&&"function"!=typeof t,z=Array.isArray,N="[ \t\n\f\r]",O=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,T=/-->/g,R=/>/g,H=RegExp(`>|${N}(?:([^\\s"'>=/]+)(${N}*=${N}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,"g"),D=/'/g,V=/"/g,j=/^(?:script|style|textarea|title)$/i,L=(t=>(e,...i)=>({_$litType$:t,strings:e,values:i}))(1),B=Symbol.for("lit-noChange"),I=Symbol.for("lit-nothing"),W=new WeakMap,F=k.createTreeWalker(k,129);function q(t,e){if(!z(t)||!t.hasOwnProperty("raw"))throw Error("invalid template strings array");return void 0!==w?w.createHTML(e):e}const K=(t,e)=>{const i=t.length-1,s=[];let r,n=2===e?"<svg>":3===e?"<math>":"",o=O;for(let e=0;e<i;e++){const i=t[e];let a,l,c=-1,d=0;for(;d<i.length&&(o.lastIndex=d,l=o.exec(i),null!==l);)d=o.lastIndex,o===O?"!--"===l[1]?o=T:void 0!==l[1]?o=R:void 0!==l[2]?(j.test(l[2])&&(r=RegExp("</"+l[2],"g")),o=H):void 0!==l[3]&&(o=H):o===H?">"===l[0]?(o=r??O,c=-1):void 0===l[1]?c=-2:(c=o.lastIndex-l[2].length,a=l[1],o=void 0===l[3]?H:'"'===l[3]?V:D):o===V||o===D?o=H:o===T||o===R?o=O:(o=H,r=void 0);const h=o===H&&t[e+1].startsWith("/>")?" ":"";n+=o===O?i+P:c>=0?(s.push(a),i.slice(0,c)+E+i.slice(c)+S+h):i+S+(-2===c?e:h)}return[q(t,n+(t[i]||"<?>")+(2===e?"</svg>":3===e?"</math>":"")),s]};class J{constructor({strings:t,_$litType$:e},i){let s;this.parts=[];let r=0,n=0;const o=t.length-1,a=this.parts,[l,c]=K(t,e);if(this.el=J.createElement(l,i),F.currentNode=this.el.content,2===e||3===e){const t=this.el.content.firstChild;t.replaceWith(...t.childNodes)}for(;null!==(s=F.nextNode())&&a.length<o;){if(1===s.nodeType){if(s.hasAttributes())for(const t of s.getAttributeNames())if(t.endsWith(E)){const e=c[n++],i=s.getAttribute(t).split(S),o=/([.?@])?(.*)/.exec(e);a.push({type:1,index:r,name:o[2],strings:i,ctor:"."===o[1]?Y:"?"===o[1]?tt:"@"===o[1]?et:Q}),s.removeAttribute(t)}else t.startsWith(S)&&(a.push({type:6,index:r}),s.removeAttribute(t));if(j.test(s.tagName)){const t=s.textContent.split(S),e=t.length-1;if(e>0){s.textContent=A?A.emptyScript:"";for(let i=0;i<e;i++)s.append(t[i],M()),F.nextNode(),a.push({type:2,index:++r});s.append(t[e],M())}}}else if(8===s.nodeType)if(s.data===C)a.push({type:2,index:r});else{let t=-1;for(;-1!==(t=s.data.indexOf(S,t+1));)a.push({type:7,index:r}),t+=S.length-1}r++}}static createElement(t,e){const i=k.createElement("template");return i.innerHTML=t,i}}function X(t,e,i=t,s){if(e===B)return e;let r=void 0!==s?i._$Co?.[s]:i._$Cl;const n=U(e)?void 0:e._$litDirective$;return r?.constructor!==n&&(r?._$AO?.(!1),void 0===n?r=void 0:(r=new n(t),r._$AT(t,i,s)),void 0!==s?(i._$Co??=[])[s]=r:i._$Cl=r),void 0!==r&&(e=X(t,r._$AS(t,e.values),r,s)),e}class G{constructor(t,e){this._$AV=[],this._$AN=void 0,this._$AD=t,this._$AM=e}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(t){const{el:{content:e},parts:i}=this._$AD,s=(t?.creationScope??k).importNode(e,!0);F.currentNode=s;let r=F.nextNode(),n=0,o=0,a=i[0];for(;void 0!==a;){if(n===a.index){let e;2===a.type?e=new Z(r,r.nextSibling,this,t):1===a.type?e=new a.ctor(r,a.name,a.strings,this,t):6===a.type&&(e=new it(r,this,t)),this._$AV.push(e),a=i[++o]}n!==a?.index&&(r=F.nextNode(),n++)}return F.currentNode=k,s}p(t){let e=0;for(const i of this._$AV)void 0!==i&&(void 0!==i.strings?(i._$AI(t,i,e),e+=i.strings.length-2):i._$AI(t[e])),e++}}class Z{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(t,e,i,s){this.type=2,this._$AH=I,this._$AN=void 0,this._$AA=t,this._$AB=e,this._$AM=i,this.options=s,this._$Cv=s?.isConnected??!0}get parentNode(){let t=this._$AA.parentNode;const e=this._$AM;return void 0!==e&&11===t?.nodeType&&(t=e.parentNode),t}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(t,e=this){t=X(this,t,e),U(t)?t===I||null==t||""===t?(this._$AH!==I&&this._$AR(),this._$AH=I):t!==this._$AH&&t!==B&&this._(t):void 0!==t._$litType$?this.$(t):void 0!==t.nodeType?this.T(t):(t=>z(t)||"function"==typeof t?.[Symbol.iterator])(t)?this.k(t):this._(t)}O(t){return this._$AA.parentNode.insertBefore(t,this._$AB)}T(t){this._$AH!==t&&(this._$AR(),this._$AH=this.O(t))}_(t){this._$AH!==I&&U(this._$AH)?this._$AA.nextSibling.data=t:this.T(k.createTextNode(t)),this._$AH=t}$(t){const{values:e,_$litType$:i}=t,s="number"==typeof i?this._$AC(t):(void 0===i.el&&(i.el=J.createElement(q(i.h,i.h[0]),this.options)),i);if(this._$AH?._$AD===s)this._$AH.p(e);else{const t=new G(s,this),i=t.u(this.options);t.p(e),this.T(i),this._$AH=t}}_$AC(t){let e=W.get(t.strings);return void 0===e&&W.set(t.strings,e=new J(t)),e}k(t){z(this._$AH)||(this._$AH=[],this._$AR());const e=this._$AH;let i,s=0;for(const r of t)s===e.length?e.push(i=new Z(this.O(M()),this.O(M()),this,this.options)):i=e[s],i._$AI(r),s++;s<e.length&&(this._$AR(i&&i._$AB.nextSibling,s),e.length=s)}_$AR(t=this._$AA.nextSibling,e){for(this._$AP?.(!1,!0,e);t!==this._$AB;){const e=x(t).nextSibling;x(t).remove(),t=e}}setConnected(t){void 0===this._$AM&&(this._$Cv=t,this._$AP?.(t))}}class Q{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(t,e,i,s,r){this.type=1,this._$AH=I,this._$AN=void 0,this.element=t,this.name=e,this._$AM=s,this.options=r,i.length>2||""!==i[0]||""!==i[1]?(this._$AH=Array(i.length-1).fill(new String),this.strings=i):this._$AH=I}_$AI(t,e=this,i,s){const r=this.strings;let n=!1;if(void 0===r)t=X(this,t,e,0),n=!U(t)||t!==this._$AH&&t!==B,n&&(this._$AH=t);else{const s=t;let o,a;for(t=r[0],o=0;o<r.length-1;o++)a=X(this,s[i+o],e,o),a===B&&(a=this._$AH[o]),n||=!U(a)||a!==this._$AH[o],a===I?t=I:t!==I&&(t+=(a??"")+r[o+1]),this._$AH[o]=a}n&&!s&&this.j(t)}j(t){t===I?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,t??"")}}class Y extends Q{constructor(){super(...arguments),this.type=3}j(t){this.element[this.name]=t===I?void 0:t}}class tt extends Q{constructor(){super(...arguments),this.type=4}j(t){this.element.toggleAttribute(this.name,!!t&&t!==I)}}class et extends Q{constructor(t,e,i,s,r){super(t,e,i,s,r),this.type=5}_$AI(t,e=this){if((t=X(this,t,e,0)??I)===B)return;const i=this._$AH,s=t===I&&i!==I||t.capture!==i.capture||t.once!==i.once||t.passive!==i.passive,r=t!==I&&(i===I||s);s&&this.element.removeEventListener(this.name,this,i),r&&this.element.addEventListener(this.name,this,t),this._$AH=t}handleEvent(t){"function"==typeof this._$AH?this._$AH.call(this.options?.host??this.element,t):this._$AH.handleEvent(t)}}class it{constructor(t,e,i){this.element=t,this.type=6,this._$AN=void 0,this._$AM=e,this.options=i}get _$AU(){return this._$AM._$AU}_$AI(t){X(this,t)}}const st=y.litHtmlPolyfillSupport;st?.(J,Z),(y.litHtmlVersions??=[]).push("3.3.3");const rt=globalThis;class nt extends b{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){const t=super.createRenderRoot();return this.renderOptions.renderBefore??=t.firstChild,t}update(t){const e=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(t),this._$Do=((t,e,i)=>{const s=i?.renderBefore??e;let r=s._$litPart$;if(void 0===r){const t=i?.renderBefore??null;s._$litPart$=r=new Z(e.insertBefore(M(),t),t,void 0,i??{})}return r._$AI(t),r})(e,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return B}}nt._$litElement$=!0,nt.finalized=!0,rt.litElementHydrateSupport?.({LitElement:nt});const ot=rt.litElementPolyfillSupport;ot?.({LitElement:nt}),(rt.litElementVersions??=[]).push("4.2.2");const at={mode:{fast:"Fast charge",grid_pv:"Grid + PV",pv_min:"PV + minimum power",pv_only:"PV exclusive",off:"No charging"},mode_short:{fast:"Fast",grid_pv:"Grid + PV",pv_min:"PV + min",pv_only:"PV only",off:"Off"},mode_help:{fast:"Charges at full power, from the grid if needed.",grid_pv:"Charges at a fixed current, combining grid and solar.",pv_min:"Uses the solar surplus; when it is not enough, charges at the minimum current below.",pv_only:"Charges only from the solar surplus. Without surplus it does not charge.",off:"The car does not charge in this battery range."},status:{disabled:"Disabled",unplugged:"Unplugged",waiting:"Waiting for data"},hint:"Drag the limits · tap a range to edit",segments:"{n} of {max} ranges",battery:"Battery",mode_label:"Mode",min_current:"Minimum current (A)",current:"Current (A)",current_placeholder:"max",current_hint:"Between {min} and {max} A. Empty = the charger maximum.",split:"Split",delete:"Delete range",save:"Save",cancel:"Cancel",saving:"Saving…",unsaved:"Unsaved changes",close:"Close",boundary:"Limit between ranges {a} and {b}",no_entity:'Pick the "Charging mode" sensor of an EV Charging Dynamic Power instance.',not_found:"Entity not found: {entity}",wrong_entity:'{entity} has no charging plan. Pick the "Charging mode" sensor.',editor_entity:"Charging mode sensor",editor_title:"Title (optional)",editor_step:"Drag step (%)",card_name:"EV Charging Plan",card_description:"Choose how the car charges in each battery range."},lt={en:at,ro:{mode:{fast:"Încărcare rapidă",grid_pv:"Rețea + PV",pv_min:"PV + putere minimă",pv_only:"PV exclusiv",off:"Fără încărcare"},mode_short:{fast:"Rapid",grid_pv:"Rețea + PV",pv_min:"PV + min",pv_only:"Doar PV",off:"Oprit"},mode_help:{fast:"Încarcă la putere maximă, din rețea dacă e nevoie.",grid_pv:"Încarcă la un curent fix, combinând rețeaua cu panourile.",pv_min:"Folosește surplusul solar; când nu ajunge, încarcă la curentul minim de mai jos.",pv_only:"Încarcă doar din surplusul solar. Fără surplus nu încarcă.",off:"Mașina nu se încarcă în acest interval al bateriei."},status:{disabled:"Dezactivat",unplugged:"Neconectată",waiting:"Se așteaptă date"},hint:"Trage limitele · atinge un interval pentru a-l edita",segments:"{n} din {max} intervale",battery:"Baterie",mode_label:"Mod",min_current:"Curent minim (A)",current:"Curent (A)",current_placeholder:"max",current_hint:"Între {min} și {max} A. Gol = maximul stației.",split:"Împarte",delete:"Șterge intervalul",save:"Salvează",cancel:"Anulează",saving:"Se salvează…",unsaved:"Modificări nesalvate",close:"Închide",boundary:"Limita dintre intervalele {a} și {b}",no_entity:"Alege senzorul „Mod de încărcare” al unei instanțe EV Charging Dynamic Power.",not_found:"Entitatea nu există: {entity}",wrong_entity:"{entity} nu are plan de încărcare. Alege senzorul „Mod de încărcare”.",editor_entity:"Senzorul „Mod de încărcare”",editor_title:"Titlu (opțional)",editor_step:"Pas la tragere (%)",card_name:"Plan de încărcare EV",card_description:"Alege cum se încarcă mașina în fiecare interval al bateriei."}};function ct(t){return lt[(t||"en").split("-")[0]]??at}function dt(t,e){return t.replace(/\{(\w+)\}/g,(t,i)=>String(e[i]??""))}const ht=["fast","grid_pv","pv_min","pv_only","off"],pt=t=>t.map(t=>({...t})),ut=(t,e)=>e>0?t[e-1].to:0,mt=(t,e)=>JSON.stringify(t.map(gt))===JSON.stringify(e.map(gt));function gt(t){const e={to:t.to,mode:t.mode};return null!=t.current&&(e.current=t.current),null!=t.min_current&&(e.min_current=t.min_current),e}function _t(t,e,i,s){if(e<0||e>=t.length-1)return t;const r=ut(t,e)+1,n=t[e+1].to-1;let o=Math.round(i/s)*s;if(o=Math.min(n,Math.max(r,o)),o===t[e].to)return t;const a=pt(t);return a[e].to=o,a}function ft(t,e){return t.length<10&&t[e].to-ut(t,e)>=2}function vt(t){return"pv_min"===t?"min_current":"fast"===t||"grid_pv"===t?"current":null}const $t="ev_charging_dynamic_power",bt="ev-charging-plan-card",yt={fast:"mdi:flash",grid_pv:"mdi:transmission-tower",pv_min:"mdi:solar-power",pv_only:"mdi:white-balance-sunny",off:"mdi:power"};class xt extends nt{constructor(){super(...arguments),this._config={},this._draft=null,this._selected=null,this._saving=!1,this._error="",this._dragging=null}static getConfigElement(){return document.createElement(`${bt}-editor`)}static getStubConfig(t){return{entity:Object.keys(t.states).find(e=>e.startsWith("sensor.")&&Array.isArray(t.states[e].attributes?.plan))??""}}setConfig(t){this._config={...t},this._draft=null,this._selected=null}getCardSize(){return null===this._selected?3:7}get _t(){return ct(this.hass?.locale?.language??this.hass?.language)}get _step(){const t=Number(this._config.step);return Number.isFinite(t)&&t>=1&&t<=25?Math.round(t):5}get _entity(){return this._config.entity?this.hass?.states[this._config.entity]:void 0}get _saved(){const t=this._entity?.attributes?.plan;return Array.isArray(t)?t:[]}get _plan(){return this._draft??this._saved}get _dirty(){return null!==this._draft&&!mt(this._draft,this._saved)}_edit(t){this._error="",this._draft=mt(t,this._saved)?null:t}_percentAt(t){const e=this.renderRoot.querySelector(".bar").getBoundingClientRect();return(t-e.left)/e.width*100}_dragStart(t,e){t.preventDefault(),t.stopPropagation(),t.currentTarget.setPointerCapture(t.pointerId),this._dragging=e}_dragMove(t){if(null===this._dragging)return;const e=_t(this._plan,this._dragging,this._percentAt(t.clientX),this._step);e!==this._plan&&this._edit(e)}_dragEnd(t){null!==this._dragging&&(t.currentTarget.releasePointerCapture?.(t.pointerId),this._dragging=null)}_handleKey(t,e){const i={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[t.key];if(!i)return;t.preventDefault();const s=t.shiftKey?1:this._step;this._edit(_t(this._plan,e,this._plan[e].to+i*s,s))}_select(t){this._selected=this._selected===t?null:t}_split(){null!==this._selected&&this._edit(function(t,e,i){if(!ft(t,e))return t;const s=ut(t,e),r=t[e].to;let n=Math.round((s+r)/2/i)*i;(n<=s||n>=r)&&(n=Math.round((s+r)/2));const o=pt(t);return o.splice(e,0,{...t[e],to:n}),o}(this._plan,this._selected,this._step))}_delete(){if(null===this._selected)return;const t=function(t,e){if(t.length<=1)return t;const i=pt(t);return i.splice(e,1),i[i.length-1].to=100,i}(this._plan,this._selected);this._selected=Math.min(this._selected,t.length-1),this._edit(t)}_cancel(){this._draft=null,this._error="",null!==this._selected&&this._selected>=this._saved.length&&(this._selected=null)}async _save(){if(this.hass&&this._draft&&this._config.entity){this._saving=!0,this._error="";try{await this.hass.callService($t,"set_plan",{plan:this._draft},{entity_id:this._config.entity});const t=this._draft,e=Date.now();for(;!mt(t,this._saved)&&Date.now()-e<3e3;)await new Promise(t=>setTimeout(t,100));this._draft===t&&(this._draft=null)}catch(t){this._error=t?.message??String(t)}finally{this._saving=!1}}}render(){const t=this._t;if(!this._config.entity)return this._message(t.no_entity);const e=this._entity;if(!e)return this._message(dt(t.not_found,{entity:this._config.entity}));if(!Array.isArray(e.attributes?.plan)||!e.attributes.plan.length)return this._message(dt(t.wrong_entity,{entity:this._config.entity}));const i=this._plan,s=Number(e.attributes.battery_level),r=null!=e.attributes.battery_level&&Number.isFinite(s),n=this._config.title??String(e.attributes.friendly_name??"").replace(/\s*(Charging mode|Mod de încărcare)$/i,""),o=e.attributes.active_segment,a=e.state,l=ht.includes(a)?t.mode[a]:t.status[a]??a,c=null!==this._selected&&this._selected<i.length?this._selected:null;return L`
      <ha-card>
        <div class="header">
          <div class="title">${n||t.card_name}</div>
          <div class="status" data-mode=${a}>
            ${ht.includes(a)?L`<ha-icon .icon=${yt[a]}></ha-icon>`:I}
            <span>${l}</span>
          </div>
        </div>

        <div class="bar-wrap">
          ${r?L`<div class="soc" style="left:${Math.min(100,Math.max(0,s))}%">
                <span class="soc-label">${t.battery} ${Math.round(s)}%</span>
              </div>`:I}
          <div class="bar">
            ${i.map((e,s)=>{const r=ut(i,s),n=e.to-r;return L`<button
                class="segment ${c===s?"selected":""} ${this._draft||o!==s?"":"active"}"
                data-mode=${e.mode}
                style="left:${r}%;width:${n}%"
                title="${r}% – ${e.to}% · ${t.mode[e.mode]}"
                aria-pressed=${c===s}
                @click=${()=>this._select(s)}
              >
                ${n>=6?L`<ha-icon .icon=${yt[e.mode]}></ha-icon>`:I}
                ${n>=14?L`<span class="seg-label">${this._segmentLabel(e)}</span>`:I}
              </button>`})}
            ${i.slice(0,-1).map((e,s)=>L`<div
                class="handle ${this._dragging===s?"dragging":""}"
                style="left:${e.to}%"
                role="slider"
                tabindex="0"
                aria-label=${dt(t.boundary,{a:s+1,b:s+2})}
                aria-valuemin=${ut(i,s)+1}
                aria-valuemax=${i[s+1].to-1}
                aria-valuenow=${e.to}
                aria-valuetext="${e.to}%"
                @pointerdown=${t=>this._dragStart(t,s)}
                @pointermove=${this._dragMove}
                @pointerup=${this._dragEnd}
                @pointercancel=${this._dragEnd}
                @keydown=${t=>this._handleKey(t,s)}
              >
                <span class="grip"></span>
                <span class="handle-value">${e.to}</span>
              </div>`)}
          </div>
          <div class="axis">
            ${[0,25,50,75,100].map(t=>L`<span style="left:${t}%">${t}</span>`)}
          </div>
        </div>

        <div class="hint">
          <span>${t.hint}</span>
          <span>${dt(t.segments,{n:i.length,max:10})}</span>
        </div>

        ${null!==c?this._renderPanel(i,c):I}
        ${this._error?L`<div class="error" role="alert">${this._error}</div>`:I}
        ${this._dirty?L`<div class="footer">
              <span class="unsaved">${t.unsaved}</span>
              <button class="btn" ?disabled=${this._saving} @click=${this._cancel}>${t.cancel}</button>
              <button class="btn primary" ?disabled=${this._saving} @click=${this._save}>
                ${this._saving?t.saving:t.save}
              </button>
            </div>`:I}
      </ha-card>
    `}_segmentLabel(t){const e=this._t;return"pv_min"===t.mode?`${e.mode_short.pv_min} ${t.min_current??6} A`:null!=t.current?`${e.mode_short[t.mode]} ${t.current} A`:e.mode_short[t.mode]}_renderPanel(t,e){const i=this._t,s=t[e],r=ut(t,e),n=vt(s.mode);return L`
      <div class="panel">
        <div class="panel-head">
          <div class="swatch" data-mode=${s.mode}>
            <ha-icon .icon=${yt[s.mode]}></ha-icon>
          </div>
          <div class="panel-title">
            <div class="range">${r}% – ${s.to}%</div>
            <div class="sub">${i.mode[s.mode]}</div>
          </div>
          <button class="icon-btn" aria-label=${i.close} title=${i.close} @click=${()=>this._selected=null}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>

        <div class="label">${i.mode_label}</div>
        <div class="chips" role="radiogroup" aria-label=${i.mode_label}>
          ${ht.map(r=>L`<button
              class="chip ${s.mode===r?"on":""}"
              data-mode=${r}
              role="radio"
              aria-checked=${s.mode===r}
              @click=${()=>this._edit(function(t,e,i){const s=pt(t),r=s[e],n={to:r.to,mode:i};return"pv_min"===i&&(n.min_current=r.min_current??6),"fast"!==i&&"grid_pv"!==i||null==r.current||(n.current=r.current),s[e]=n,s}(t,e,r))}
            >
              <span class="dot"></span>${i.mode[r]}
            </button>`)}
        </div>
        <div class="help">${i.mode_help[s.mode]}</div>

        ${n?L`<label class="field">
              <span class="label">${"min_current"===n?i.min_current:i.current}</span>
              <input
                type="number"
                inputmode="numeric"
                min=${6}
                max=${32}
                step="1"
                placeholder=${"current"===n?i.current_placeholder:""}
                .value=${null!=s[n]?String(s[n]):""}
                @change=${i=>this._edit(function(t,e,i){const s=vt(t[e].mode);if(!s)return t;const r=pt(t),n=Math.round(Number(i));return""!==i.trim()&&Number.isFinite(n)?r[e][s]=Math.min(32,Math.max(6,n)):"min_current"===s?r[e].min_current=6:delete r[e].current,r}(t,e,i.target.value))}
              />
              ${"current"===n?L`<span class="help"
                    >${dt(i.current_hint,{min:6,max:32})}</span
                  >`:I}
            </label>`:I}

        <div class="actions">
          <button class="btn" ?disabled=${!ft(t,e)} @click=${this._split}>
            <ha-icon icon="mdi:arrow-split-vertical"></ha-icon>${i.split}
          </button>
          <button class="btn danger" ?disabled=${t.length<=1} @click=${this._delete}>
            <ha-icon icon="mdi:trash-can-outline"></ha-icon>${i.delete}
          </button>
        </div>
      </div>
    `}_message(t){return L`<ha-card><div class="message">${t}</div></ha-card>`}}xt.properties={hass:{attribute:!1},_config:{state:!0},_draft:{state:!0},_selected:{state:!0},_saving:{state:!0},_error:{state:!0}},xt.styles=((t,...e)=>{const s=1===t.length?t[0]:e.reduce((e,i,s)=>e+(t=>{if(!0===t._$cssResult$)return t.cssText;if("number"==typeof t)return t;throw Error("Value passed to 'css' function must be a 'css' function result: "+t+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(i)+t[s+1],t[0]);return new r(s,t,i)})`
    :host {
      --ev-fast: #e5484d;
      --ev-grid-pv: #3b82f6;
      --ev-pv-min: #43a047;
      --ev-pv-only: #f5b83d;
      --ev-off: #8b93a1;
      display: block;
    }
    ha-card {
      padding: 16px;
      overflow: hidden;
    }
    [data-mode='fast'] { --mode: var(--ev-fast); --on-mode: #fff; }
    [data-mode='grid_pv'] { --mode: var(--ev-grid-pv); --on-mode: #fff; }
    [data-mode='pv_min'] { --mode: var(--ev-pv-min); --on-mode: #fff; }
    [data-mode='pv_only'] { --mode: var(--ev-pv-only); --on-mode: #2b2100; }
    [data-mode='off'] { --mode: var(--ev-off); --on-mode: #fff; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 12px;
      margin-bottom: 30px;
    }
    .title {
      flex: 1 1 8em;
      min-width: 0;
      font-size: 1.15em;
      font-weight: 500;
      color: var(--primary-text-color);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.85em;
      font-weight: 500;
      color: var(--primary-text-color);
      background: color-mix(in srgb, var(--mode, var(--ev-off)) 22%, transparent);
      border: 1px solid color-mix(in srgb, var(--mode, var(--ev-off)) 60%, transparent);
    }
    .status ha-icon { --mdc-icon-size: 16px; }

    .bar-wrap { position: relative; padding: 0 2px; }
    .bar {
      position: relative;
      height: 56px;
      border-radius: 12px;
      background: var(--divider-color, #444);
      touch-action: pan-y;
    }
    .segment {
      position: absolute;
      top: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      margin: 0;
      padding: 0 4px;
      border: 0;
      box-sizing: border-box;
      font: inherit;
      color: var(--on-mode);
      background: var(--mode);
      cursor: pointer;
      overflow: hidden;
      transition: filter 0.15s;
    }
    .segment:first-of-type { border-radius: 12px 0 0 12px; }
    .segment:last-of-type { border-radius: 0 12px 12px 0; }
    .segment:only-of-type { border-radius: 12px; }
    .segment:hover { filter: brightness(1.08); }
    .segment.selected { box-shadow: inset 0 0 0 3px var(--primary-text-color); z-index: 1; }
    .segment.active::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 4px;
      background: var(--on-mode);
      opacity: 0.85;
    }
    .segment:focus-visible, .handle:focus-visible, .chip:focus-visible, .btn:focus-visible,
    .icon-btn:focus-visible, input:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .segment ha-icon { --mdc-icon-size: 18px; }
    .seg-label {
      max-width: 100%;
      font-size: 0.75em;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .handle {
      position: absolute;
      top: -4px;
      bottom: -4px;
      width: 28px;
      margin-left: -14px;
      z-index: 2;
      display: flex;
      justify-content: center;
      cursor: ew-resize;
      touch-action: none;
    }
    .grip {
      width: 8px;
      border-radius: 4px;
      background: var(--card-background-color, #fff);
      border: 1px solid var(--secondary-text-color, #888);
      box-sizing: border-box;
    }
    .handle:hover .grip, .handle.dragging .grip {
      background: var(--primary-text-color);
    }
    .handle-value {
      position: absolute;
      top: calc(100% + 2px);
      font-size: 0.72em;
      font-weight: 600;
      color: var(--primary-text-color);
      font-variant-numeric: tabular-nums;
    }

    /* Battery marker: a label pointing at the bar, with a notch under it,
       so it never runs across the text inside a segment. */
    .soc {
      position: absolute;
      top: 0;
      height: 56px;
      width: 0;
      z-index: 3;
      pointer-events: none;
    }
    .soc::before, .soc::after {
      content: '';
      position: absolute;
      left: -6px;
      border: 6px solid transparent;
    }
    .soc::before { top: -5px; border-top-color: var(--primary-text-color); border-bottom: 0; }
    .soc::after { bottom: -5px; border-bottom-color: var(--primary-text-color); border-top: 0; }
    .soc-label {
      position: absolute;
      bottom: calc(100% + 5px);
      left: 0;
      transform: translateX(-50%);
      padding: 1px 6px;
      border-radius: 6px;
      font-size: 0.72em;
      font-weight: 600;
      white-space: nowrap;
      color: var(--card-background-color, #fff);
      background: var(--primary-text-color);
    }

    .axis {
      position: relative;
      height: 34px;
      margin-top: 18px;
      font-size: 0.72em;
      color: var(--secondary-text-color);
    }
    .axis span { position: absolute; transform: translateX(-50%); }
    .axis span:first-child { transform: none; }
    .axis span:last-child { transform: translateX(-100%); }

    .hint {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 0.8em;
      color: var(--secondary-text-color);
    }

    .panel {
      margin-top: 14px;
      padding: 14px;
      border: 1px solid var(--divider-color, #444);
      border-radius: 12px;
    }
    .panel-head { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .swatch {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      flex: none;
      border-radius: 10px;
      color: var(--on-mode);
      background: var(--mode);
    }
    .panel-title { flex: 1; min-width: 0; }
    .range { font-size: 1.1em; font-weight: 600; color: var(--primary-text-color); }
    .sub { font-size: 0.85em; color: var(--secondary-text-color); }
    .label {
      display: block;
      margin-bottom: 6px;
      font-size: 0.72em;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--secondary-text-color);
    }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 10px;
      border: 2px solid var(--divider-color, #444);
      font: inherit;
      font-size: 0.85em;
      font-weight: 500;
      color: var(--primary-text-color);
      background: transparent;
      cursor: pointer;
    }
    .chip .dot { width: 10px; height: 10px; border-radius: 3px; background: var(--mode); }
    .chip.on {
      border-color: var(--mode);
      background: color-mix(in srgb, var(--mode) 22%, transparent);
    }
    .help { display: block; margin-top: 8px; font-size: 0.82em; color: var(--secondary-text-color); }
    .field { display: block; margin-top: 14px; }
    input {
      width: 110px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-size: 1.05em;
      font-weight: 600;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
    .actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
    .actions .btn { flex: 1; justify-content: center; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-weight: 500;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      cursor: pointer;
      white-space: nowrap;
    }
    .btn ha-icon { --mdc-icon-size: 18px; }
    .btn.danger { color: var(--error-color, #db4437); }
    .btn.primary {
      border-color: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #fff);
      background: var(--primary-color, #03a9f4);
    }
    .btn:disabled { opacity: 0.45; cursor: default; }
    .icon-btn {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      flex: none;
      border: 0;
      border-radius: 50%;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      cursor: pointer;
    }
    .footer { display: flex; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }
    .unsaved { flex: 1; font-size: 0.85em; color: var(--secondary-text-color); }
    .error { margin-top: 12px; font-size: 0.9em; color: var(--error-color, #db4437); }
    .message { color: var(--secondary-text-color); }
  `;class At extends nt{constructor(){super(...arguments),this._config={}}setConfig(t){this._config=t}render(){const t=ct(this.hass?.locale?.language??this.hass?.language),e={entity:t.editor_entity,title:t.editor_title,step:t.editor_step},i=[{name:"entity",required:!0,selector:{entity:{filter:{integration:$t,domain:"sensor"}}}},{name:"title",selector:{text:{}}},{name:"step",selector:{number:{min:1,max:25,step:1,mode:"box"}}}];return L`<ha-form
      .hass=${this.hass}
      .data=${this._config}
      .schema=${i}
      .computeLabel=${t=>e[t.name]??t.name}
      @value-changed=${this._changed}
    ></ha-form>`}_changed(t){t.stopPropagation(),this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:t.detail.value},bubbles:!0,composed:!0}))}}At.properties={hass:{attribute:!1},_config:{state:!0}},customElements.get(bt)||customElements.define(bt,xt),customElements.get(`${bt}-editor`)||customElements.define(`${bt}-editor`,At);const wt=ct("en"),Et=window.customCards??=[];Et.some(t=>t.type===bt)||Et.push({type:bt,name:wt.card_name,description:wt.card_description,preview:!1,documentationURL:"https://github.com/nmatei/ha-ev-charging-dynamic-power"});
