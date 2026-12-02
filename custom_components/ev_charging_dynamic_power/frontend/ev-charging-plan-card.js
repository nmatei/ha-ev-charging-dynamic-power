const e=globalThis,t=e.ShadowRoot&&(void 0===e.ShadyCSS||e.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,i=Symbol(),r=new WeakMap;let s=class{constructor(e,t,r){if(this._$cssResult$=!0,r!==i)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o;const i=this.t;if(t&&void 0===e){const t=void 0!==i&&1===i.length;t&&(e=r.get(i)),void 0===e&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),t&&r.set(i,e))}return e}toString(){return this.cssText}};const n=t?e=>e:e=>e instanceof CSSStyleSheet?(e=>{let t="";for(const i of e.cssRules)t+=i.cssText;return(e=>new s("string"==typeof e?e:e+"",void 0,i))(t)})(e):e,{is:a,defineProperty:o,getOwnPropertyDescriptor:l,getOwnPropertyNames:d,getOwnPropertySymbols:c,getPrototypeOf:h}=Object,p=globalThis,u=p.trustedTypes,m=u?u.emptyScript:"",_=p.reactiveElementPolyfillSupport,f=(e,t)=>e,g={toAttribute(e,t){switch(t){case Boolean:e=e?m:null;break;case Object:case Array:e=null==e?e:JSON.stringify(e)}return e},fromAttribute(e,t){let i=e;switch(t){case Boolean:i=null!==e;break;case Number:i=null===e?null:Number(e);break;case Object:case Array:try{i=JSON.parse(e)}catch(e){i=null}}return i}},b=(e,t)=>!a(e,t),v={attribute:!0,type:String,converter:g,reflect:!1,useDefault:!1,hasChanged:b};Symbol.metadata??=Symbol("metadata"),p.litPropertyMetadata??=new WeakMap;let $=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??=[]).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=v){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){const i=Symbol(),r=this.getPropertyDescriptor(e,i,t);void 0!==r&&o(this.prototype,e,r)}}static getPropertyDescriptor(e,t,i){const{get:r,set:s}=l(this.prototype,e)??{get(){return this[t]},set(e){this[t]=e}};return{get:r,set(t){const n=r?.call(this);s?.call(this,t),this.requestUpdate(e,n,i)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??v}static _$Ei(){if(this.hasOwnProperty(f("elementProperties")))return;const e=h(this);e.finalize(),void 0!==e.l&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(f("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(f("properties"))){const e=this.properties,t=[...d(e),...c(e)];for(const i of t)this.createProperty(i,e[i])}const e=this[Symbol.metadata];if(null!==e){const t=litPropertyMetadata.get(e);if(void 0!==t)for(const[e,i]of t)this.elementProperties.set(e,i)}this._$Eh=new Map;for(const[e,t]of this.elementProperties){const i=this._$Eu(e,t);void 0!==i&&this._$Eh.set(i,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){const t=[];if(Array.isArray(e)){const i=new Set(e.flat(1/0).reverse());for(const e of i)t.unshift(n(e))}else void 0!==e&&t.push(n(e));return t}static _$Eu(e,t){const i=t.attribute;return!1===i?void 0:"string"==typeof i?i:"string"==typeof e?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??=new Set).add(e),void 0!==this.renderRoot&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){const e=new Map,t=this.constructor.elementProperties;for(const i of t.keys())this.hasOwnProperty(i)&&(e.set(i,this[i]),delete this[i]);e.size>0&&(this._$Ep=e)}createRenderRoot(){const i=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return((i,r)=>{if(t)i.adoptedStyleSheets=r.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(const t of r){const r=document.createElement("style"),s=e.litNonce;void 0!==s&&r.setAttribute("nonce",s),r.textContent=t.cssText,i.appendChild(r)}})(i,this.constructor.elementStyles),i}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,i){this._$AK(e,i)}_$ET(e,t){const i=this.constructor.elementProperties.get(e),r=this.constructor._$Eu(e,i);if(void 0!==r&&!0===i.reflect){const s=(void 0!==i.converter?.toAttribute?i.converter:g).toAttribute(t,i.type);this._$Em=e,null==s?this.removeAttribute(r):this.setAttribute(r,s),this._$Em=null}}_$AK(e,t){const i=this.constructor,r=i._$Eh.get(e);if(void 0!==r&&this._$Em!==r){const e=i.getPropertyOptions(r),s="function"==typeof e.converter?{fromAttribute:e.converter}:void 0!==e.converter?.fromAttribute?e.converter:g;this._$Em=r;const n=s.fromAttribute(t,e.type);this[r]=n??this._$Ej?.get(r)??n,this._$Em=null}}requestUpdate(e,t,i,r=!1,s){if(void 0!==e){const n=this.constructor;if(!1===r&&(s=this[e]),i??=n.getPropertyOptions(e),!((i.hasChanged??b)(s,t)||i.useDefault&&i.reflect&&s===this._$Ej?.get(e)&&!this.hasAttribute(n._$Eu(e,i))))return;this.C(e,t,i)}!1===this.isUpdatePending&&(this._$ES=this._$EP())}C(e,t,{useDefault:i,reflect:r,wrapped:s},n){i&&!(this._$Ej??=new Map).has(e)&&(this._$Ej.set(e,n??t??this[e]),!0!==s||void 0!==n)||(this._$AL.has(e)||(this.hasUpdated||i||(t=void 0),this._$AL.set(e,t)),!0===r&&this._$Em!==e&&(this._$Eq??=new Set).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}const e=this.scheduleUpdate();return null!=e&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(const[e,t]of this._$Ep)this[e]=t;this._$Ep=void 0}const e=this.constructor.elementProperties;if(e.size>0)for(const[t,i]of e){const{wrapped:e}=i,r=this[t];!0!==e||this._$AL.has(t)||void 0===r||this.C(t,void 0,i,r)}}let e=!1;const t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(e=>e.hostUpdate?.()),this.update(t)):this._$EM()}catch(t){throw e=!1,this._$EM(),t}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(e){}firstUpdated(e){}};$.elementStyles=[],$.shadowRootOptions={mode:"open"},$[f("elementProperties")]=new Map,$[f("finalized")]=new Map,_?.({ReactiveElement:$}),(p.reactiveElementVersions??=[]).push("2.1.2");const x=globalThis,y=e=>e,w=x.trustedTypes,A=w?w.createPolicy("lit-html",{createHTML:e=>e}):void 0,k="$lit$",S=`lit$${Math.random().toFixed(9).slice(2)}$`,E="?"+S,P=`<${E}>`,z=document,C=()=>z.createComment(""),M=e=>null===e||"object"!=typeof e&&"function"!=typeof e,N=Array.isArray,T="[ \t\n\f\r]",U=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,D=/-->/g,O=/>/g,R=RegExp(`>|${T}(?:([^\\s"'>=/]+)(${T}*=${T}*(?:[^ \t\n\f\r"'\`<>=]|("|')|))|$)`,"g"),L=/'/g,H=/"/g,V=/^(?:script|style|textarea|title)$/i,I=(e=>(t,...i)=>({_$litType$:e,strings:t,values:i}))(1),j=Symbol.for("lit-noChange"),B=Symbol.for("lit-nothing"),W=new WeakMap,F=z.createTreeWalker(z,129);function q(e,t){if(!N(e)||!e.hasOwnProperty("raw"))throw Error("invalid template strings array");return void 0!==A?A.createHTML(t):t}const K=(e,t)=>{const i=e.length-1,r=[];let s,n=2===t?"<svg>":3===t?"<math>":"",a=U;for(let t=0;t<i;t++){const i=e[t];let o,l,d=-1,c=0;for(;c<i.length&&(a.lastIndex=c,l=a.exec(i),null!==l);)c=a.lastIndex,a===U?"!--"===l[1]?a=D:void 0!==l[1]?a=O:void 0!==l[2]?(V.test(l[2])&&(s=RegExp("</"+l[2],"g")),a=R):void 0!==l[3]&&(a=R):a===R?">"===l[0]?(a=s??U,d=-1):void 0===l[1]?d=-2:(d=a.lastIndex-l[2].length,o=l[1],a=void 0===l[3]?R:'"'===l[3]?H:L):a===H||a===L?a=R:a===D||a===O?a=U:(a=R,s=void 0);const h=a===R&&e[t+1].startsWith("/>")?" ":"";n+=a===U?i+P:d>=0?(r.push(o),i.slice(0,d)+k+i.slice(d)+S+h):i+S+(-2===d?t:h)}return[q(e,n+(e[i]||"<?>")+(2===t?"</svg>":3===t?"</math>":"")),r]};class G{constructor({strings:e,_$litType$:t},i){let r;this.parts=[];let s=0,n=0;const a=e.length-1,o=this.parts,[l,d]=K(e,t);if(this.el=G.createElement(l,i),F.currentNode=this.el.content,2===t||3===t){const e=this.el.content.firstChild;e.replaceWith(...e.childNodes)}for(;null!==(r=F.nextNode())&&o.length<a;){if(1===r.nodeType){if(r.hasAttributes())for(const e of r.getAttributeNames())if(e.endsWith(k)){const t=d[n++],i=r.getAttribute(e).split(S),a=/([.?@])?(.*)/.exec(t);o.push({type:1,index:s,name:a[2],strings:i,ctor:"."===a[1]?Q:"?"===a[1]?ee:"@"===a[1]?te:Y}),r.removeAttribute(e)}else e.startsWith(S)&&(o.push({type:6,index:s}),r.removeAttribute(e));if(V.test(r.tagName)){const e=r.textContent.split(S),t=e.length-1;if(t>0){r.textContent=w?w.emptyScript:"";for(let i=0;i<t;i++)r.append(e[i],C()),F.nextNode(),o.push({type:2,index:++s});r.append(e[t],C())}}}else if(8===r.nodeType)if(r.data===E)o.push({type:2,index:s});else{let e=-1;for(;-1!==(e=r.data.indexOf(S,e+1));)o.push({type:7,index:s}),e+=S.length-1}s++}}static createElement(e,t){const i=z.createElement("template");return i.innerHTML=e,i}}function J(e,t,i=e,r){if(t===j)return t;let s=void 0!==r?i._$Co?.[r]:i._$Cl;const n=M(t)?void 0:t._$litDirective$;return s?.constructor!==n&&(s?._$AO?.(!1),void 0===n?s=void 0:(s=new n(e),s._$AT(e,i,r)),void 0!==r?(i._$Co??=[])[r]=s:i._$Cl=s),void 0!==s&&(t=J(e,s._$AS(e,t.values),s,r)),t}class X{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){const{el:{content:t},parts:i}=this._$AD,r=(e?.creationScope??z).importNode(t,!0);F.currentNode=r;let s=F.nextNode(),n=0,a=0,o=i[0];for(;void 0!==o;){if(n===o.index){let t;2===o.type?t=new Z(s,s.nextSibling,this,e):1===o.type?t=new o.ctor(s,o.name,o.strings,this,e):6===o.type&&(t=new ie(s,this,e)),this._$AV.push(t),o=i[++a]}n!==o?.index&&(s=F.nextNode(),n++)}return F.currentNode=z,r}p(e){let t=0;for(const i of this._$AV)void 0!==i&&(void 0!==i.strings?(i._$AI(e,i,t),t+=i.strings.length-2):i._$AI(e[t])),t++}}class Z{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,i,r){this.type=2,this._$AH=B,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=i,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode;const t=this._$AM;return void 0!==t&&11===e?.nodeType&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=J(this,e,t),M(e)?e===B||null==e||""===e?(this._$AH!==B&&this._$AR(),this._$AH=B):e!==this._$AH&&e!==j&&this._(e):void 0!==e._$litType$?this.$(e):void 0!==e.nodeType?this.T(e):(e=>N(e)||"function"==typeof e?.[Symbol.iterator])(e)?this.k(e):this._(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==B&&M(this._$AH)?this._$AA.nextSibling.data=e:this.T(z.createTextNode(e)),this._$AH=e}$(e){const{values:t,_$litType$:i}=e,r="number"==typeof i?this._$AC(e):(void 0===i.el&&(i.el=G.createElement(q(i.h,i.h[0]),this.options)),i);if(this._$AH?._$AD===r)this._$AH.p(t);else{const e=new X(r,this),i=e.u(this.options);e.p(t),this.T(i),this._$AH=e}}_$AC(e){let t=W.get(e.strings);return void 0===t&&W.set(e.strings,t=new G(e)),t}k(e){N(this._$AH)||(this._$AH=[],this._$AR());const t=this._$AH;let i,r=0;for(const s of e)r===t.length?t.push(i=new Z(this.O(C()),this.O(C()),this,this.options)):i=t[r],i._$AI(s),r++;r<t.length&&(this._$AR(i&&i._$AB.nextSibling,r),t.length=r)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){const t=y(e).nextSibling;y(e).remove(),e=t}}setConnected(e){void 0===this._$AM&&(this._$Cv=e,this._$AP?.(e))}}class Y{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,i,r,s){this.type=1,this._$AH=B,this._$AN=void 0,this.element=e,this.name=t,this._$AM=r,this.options=s,i.length>2||""!==i[0]||""!==i[1]?(this._$AH=Array(i.length-1).fill(new String),this.strings=i):this._$AH=B}_$AI(e,t=this,i,r){const s=this.strings;let n=!1;if(void 0===s)e=J(this,e,t,0),n=!M(e)||e!==this._$AH&&e!==j,n&&(this._$AH=e);else{const r=e;let a,o;for(e=s[0],a=0;a<s.length-1;a++)o=J(this,r[i+a],t,a),o===j&&(o=this._$AH[a]),n||=!M(o)||o!==this._$AH[a],o===B?e=B:e!==B&&(e+=(o??"")+s[a+1]),this._$AH[a]=o}n&&!r&&this.j(e)}j(e){e===B?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??"")}}class Q extends Y{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===B?void 0:e}}class ee extends Y{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==B)}}class te extends Y{constructor(e,t,i,r,s){super(e,t,i,r,s),this.type=5}_$AI(e,t=this){if((e=J(this,e,t,0)??B)===j)return;const i=this._$AH,r=e===B&&i!==B||e.capture!==i.capture||e.once!==i.once||e.passive!==i.passive,s=e!==B&&(i===B||r);r&&this.element.removeEventListener(this.name,this,i),s&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){"function"==typeof this._$AH?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}}class ie{constructor(e,t,i){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=i}get _$AU(){return this._$AM._$AU}_$AI(e){J(this,e)}}const re=x.litHtmlPolyfillSupport;re?.(G,Z),(x.litHtmlVersions??=[]).push("3.3.3");const se=globalThis;class ne extends ${constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){const e=super.createRenderRoot();return this.renderOptions.renderBefore??=e.firstChild,e}update(e){const t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=((e,t,i)=>{const r=i?.renderBefore??t;let s=r._$litPart$;if(void 0===s){const e=i?.renderBefore??null;r._$litPart$=s=new Z(t.insertBefore(C(),e),e,void 0,i??{})}return s._$AI(e),s})(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return j}}ne._$litElement$=!0,ne.finalized=!0,se.litElementHydrateSupport?.({LitElement:ne});const ae=se.litElementPolyfillSupport;ae?.({LitElement:ne}),(se.litElementVersions??=[]).push("4.2.2");const oe={mode:{fast:"Fast charge",grid_pv:"Grid + PV",pv_min:"PV + min power",pv_only:"PV exclusive",schedule:"Charger schedule",off:"No charging"},mode_short:{fast:"Fast",grid_pv:"Grid + PV",pv_min:"PV + min",pv_only:"PV only",schedule:"Schedule",off:"Off"},mode_tiny:{fast:"Fast",grid_pv:"Grid",pv_min:"PV",pv_only:"PV",schedule:"Sched",off:"Off"},mode_help:{fast:"Charges at full power, from the grid if needed.",grid_pv:"Charges at a fixed current, combining grid and solar.",pv_min:"Uses the solar surplus; when it is not enough, charges at the minimum current below.",pv_only:"Charges only from the solar surplus. Without surplus it does not charge.",schedule:"The charger follows the schedule set up in its own app. Nothing else is changed on it.",off:"The car does not charge in this battery range."},status:{disabled:"Disabled",unplugged:"Unplugged",waiting:"Waiting for data"},info:"How it works",info_drag:"Drag the numbered handles under the bar to move a limit. Tap a range to change how the car charges in it.",info_ranges:"{n} of {max} ranges in use, each at least {min} % wide. Tap a range, then “Split” to add one or “Delete range” to remove it.",info_rename:"Rename this profile.",info_delete:"Delete this profile.",info_add:"Add a profile, up to {max}.",battery:"Battery",battery_stale:"Last known value — the battery sensor is unavailable",mode_label:"Mode",min_current:"Minimum current (A)",grid_allowance:"Allowed from grid (W)",grid_allowance_hint:"Between -{max} and {max} W. Positive: may take this much from the grid, so the last amp of solar is used instead of exported. Negative: always leaves this much as export. Empty = 0.",current:"Current (A)",current_placeholder:"max",current_hint:"Between {min} and {max} A. Empty = the charger maximum.",split:"Split",delete:"Delete range",save:"Save",cancel:"Cancel",saving:"Saving…",unsaved:"Unsaved changes",close:"Close",boundary:"Limit between ranges {a} and {b}",no_entity:'Pick the "Charging mode" sensor of an EV Charging Dynamic Power instance.',not_found:"Entity not found: {entity}",wrong_entity:'{entity} has no charging plan. Pick the "Charging mode" sensor.',editor_entity:"Charging mode sensor",editor_title:"Title (optional)",editor_step:"Drag step (%)",card_name:"EV Charging Plan",card_description:"Choose how the car charges in each battery range.",charge_mode:"Charge mode",charge_mode_keep:"Leave as is",charge_mode_option:{monophasic:"1 phase",threephasic:"3 phase",mixed:"Mixed"},charger_power:"Charger power now",from_solar:"from solar",from_grid:"partly or fully from the grid",profiles:"Profiles",profile_active:"active",add_profile:"New profile",rename_profile:"Rename profile",delete_profile:"Delete profile",profile_name:"Profile name",add:"Add",rename:"Rename",confirm_delete:"Delete the profile “{name}”?",activate:"Activate",activate_for:"Activate “{name}” for:",forever:"Until I change it",n_hours:"{n} h",until:"Active until {time}, then back to “{name}”.",keep:"Keep it active",save_first:"Save or cancel your changes first",editing_inactive:"You are editing “{name}”, which is not the active profile.",hours:"Active hours",hours_all:"All day",hours_custom:"Only between",hours_from:"Start",hours_to:"Stop",at_time:"At a time",sunrise:"Sunrise",sunset:"Sunset",outside_hours:"Outside active hours",scheduled_at:"Scheduled at {time}",hours_sun:"Sunrise – Sunset",disabled:"Disabled",disabled_help:"The charger is left alone and its settings are put back as they were before. Set it up by hand or in its own app; nothing here will change it.",disable:"Disable",disable_for:"Leave the charger alone for:"},le={en:oe,ro:{mode:{fast:"Încărcare rapidă",grid_pv:"Rețea + PV",pv_min:"PV + putere min",pv_only:"PV exclusiv",schedule:"Programul stației",off:"Fără încărcare"},mode_short:{fast:"Rapid",grid_pv:"Rețea + PV",pv_min:"PV + min",pv_only:"Doar PV",schedule:"Program",off:"Oprit"},mode_tiny:{fast:"Rapid",grid_pv:"Rețea",pv_min:"PV",pv_only:"PV",schedule:"Prog",off:"Oprit"},mode_help:{fast:"Încarcă la putere maximă, din rețea dacă e nevoie.",grid_pv:"Încarcă la un curent fix, combinând rețeaua cu panourile.",pv_min:"Folosește surplusul solar; când nu ajunge, încarcă la curentul minim de mai jos.",pv_only:"Încarcă doar din surplusul solar. Fără surplus nu încarcă.",schedule:"Stația urmează programul setat în aplicația ei. Nimic altceva nu se schimbă pe ea.",off:"Mașina nu se încarcă în acest interval al bateriei."},status:{disabled:"Dezactivat",unplugged:"Neconectată",waiting:"Se așteaptă date"},info:"Cum funcționează",info_drag:"Trage mânerele cu numere de sub bară ca să muți o limită. Atinge un interval ca să schimbi cum se încarcă mașina în el.",info_ranges:"{n} din {max} intervale folosite, fiecare de cel puțin {min} %. Atinge un interval, apoi „Împarte” ca să adaugi unul sau „Șterge intervalul” ca să-l elimini.",info_rename:"Redenumește acest profil.",info_delete:"Șterge acest profil.",info_add:"Adaugă un profil, cel mult {max}.",battery:"Baterie",battery_stale:"Ultima valoare cunoscută — senzorul bateriei nu răspunde",mode_label:"Mod",min_current:"Curent minim (A)",grid_allowance:"Permis din rețea (W)",grid_allowance_hint:"Între -{max} și {max} W. Pozitiv: poate lua atât din rețea, ca ultimul amper produs de panouri să fie folosit, nu injectat. Negativ: lasă mereu atât la export. Gol = 0.",current:"Curent (A)",current_placeholder:"max",current_hint:"Între {min} și {max} A. Gol = maximul stației.",split:"Împarte",delete:"Șterge intervalul",save:"Salvează",cancel:"Anulează",saving:"Se salvează…",unsaved:"Modificări nesalvate",close:"Închide",boundary:"Limita dintre intervalele {a} și {b}",no_entity:"Alege senzorul „Mod de încărcare” al unei instanțe EV Charging Dynamic Power.",not_found:"Entitatea nu există: {entity}",wrong_entity:"{entity} nu are plan de încărcare. Alege senzorul „Mod de încărcare”.",editor_entity:"Senzorul „Mod de încărcare”",editor_title:"Titlu (opțional)",editor_step:"Pas la tragere (%)",card_name:"Plan de încărcare EV",card_description:"Alege cum se încarcă mașina în fiecare interval al bateriei.",charge_mode:"Mod de încărcare",charge_mode_keep:"Nu schimba",charge_mode_option:{monophasic:"1 fază",threephasic:"3 faze",mixed:"Mixt"},charger_power:"Puterea stației acum",from_solar:"din solar",from_grid:"parțial sau total din rețea",profiles:"Profile",profile_active:"activ",add_profile:"Profil nou",rename_profile:"Redenumește profilul",delete_profile:"Șterge profilul",profile_name:"Numele profilului",add:"Adaugă",rename:"Redenumește",confirm_delete:"Ștergi profilul „{name}”?",activate:"Activează",activate_for:"Activează „{name}” pentru:",forever:"Până îl schimb eu",n_hours:"{n} h",until:"Activ până la {time}, apoi revine la „{name}”.",keep:"Păstrează-l activ",save_first:"Salvează sau anulează modificările mai întâi",editing_inactive:"Editezi „{name}”, care nu este profilul activ.",hours:"Ore active",hours_all:"Toată ziua",hours_custom:"Doar între",hours_from:"Start",hours_to:"Stop",at_time:"La o oră",sunrise:"Răsărit",sunset:"Apus",outside_hours:"În afara orelor active",scheduled_at:"Programat la {time}",hours_sun:"Răsărit – Apus",disabled:"Dezactivat",disabled_help:"Stația e lăsată în pace, iar setările ei sunt puse înapoi cum erau înainte. O configurezi manual sau din aplicația ei; nimic de aici nu o mai schimbă.",disable:"Dezactivează",disable_for:"Lasă stația în pace pentru:"}};function de(e){return le[(e||"en").split("-")[0]]??oe}function ce(e,t){return e.replace(/\{(\w+)\}/g,(e,i)=>String(t[i]??""))}const he=["fast","grid_pv","pv_min","pv_only","schedule","off"],pe=e=>"off"!==e&&"schedule"!==e,ue=1e3,me=["pv_min","pv_only"],_e={monophasic:1,threephasic:3};const fe=e=>e.map(e=>({...e})),ge=(e,t)=>t>0?e[t-1].to:0,be=(e,t)=>JSON.stringify(e.map(ve))===JSON.stringify(t.map(ve));function ve(e){const t={to:e.to,mode:e.mode};return null!=e.current&&(t.current=e.current),null!=e.min_current&&(t.min_current=e.min_current),e.charge_mode&&(t.charge_mode=e.charge_mode),e.start&&e.end&&(t.start=e.start,t.end=e.end),e.grid_allowance&&(t.grid_allowance=e.grid_allowance),t}function $e(e,t,i,r){if(t<0||t>=e.length-1)return e;const s=ge(e,t)+5,n=e[t+1].to-5;if(s>n)return e;let a=Math.round(i/r)*r;if(a=Math.min(n,Math.max(s,a)),a===e[t].to)return e;const o=fe(e);return o[t].to=a,o}function xe(e,t){return e.length<10&&e[t].to-ge(e,t)>=10}function ye(e){return"pv_min"===e?"min_current":"fast"===e||"grid_pv"===e?"current":null}const we={start:"07:00",end:"21:00"},Ae=/^(([01]\d|2[0-3]):[0-5]\d|sunrise|sunset)$/;function ke(e,t,i){if(!pe(e[t].mode))return e;const r=fe(e);return i?Ae.test(i.start)&&Ae.test(i.end)&&i.start!==i.end?(r[t].start=i.start,r[t].end=i.end,r):e:(delete r[t].start,delete r[t].end,r)}const Se="ev_charging_dynamic_power",Ee="ev-charging-plan-card",Pe="disabled",ze=[0,1,2,3,6,12,24],Ce={fast:"mdi:flash",grid_pv:"mdi:transmission-tower",pv_min:"mdi:solar-power",pv_only:"mdi:white-balance-sunny",schedule:"mdi:calendar-clock",off:"mdi:power"};function Me(e,t){const i=[];for(let r=0;r<e.length-1;r++){const s=r>0&&e[r].to-e[r-1].to<t;i.push(s?1-i[r-1]:0)}return i}class Ne extends ne{constructor(){super(...arguments),this._config={},this._draft=null,this._selected=null,this._view=null,this._ask=null,this._name="",this._info=!1,this._allowanceInfo=!1,this._busy=!1,this._error="",this._dragging=null,this._pendingView=null}static getConfigElement(){return document.createElement(`${Ee}-editor`)}static getStubConfig(e){return{entity:Object.keys(e.states).find(t=>t.startsWith("sensor.")&&Array.isArray(e.states[t].attributes?.plan))??""}}setConfig(e){this._config={...e},this._draft=null,this._selected=null,this._view=null,this._ask=null}getCardSize(){return null===this._selected?4:8}willUpdate(e){const t=this._profiles;if(this._pendingView){const e=t.find(e=>e.name===this._pendingView);e&&(this._view=e.id,this._pendingView=null)}this._view&&this._view!==Pe&&!t.some(e=>e.id===this._view)&&(this._view=null,this._draft=null)}get _lang(){return this.hass?.locale?.language??this.hass?.language}get _t(){return de(this._lang)}get _step(){const e=Number(this._config.step);return Number.isFinite(e)&&e>=1&&e<=25?Math.round(e):5}get _entity(){return this._config.entity?this.hass?.states[this._config.entity]:void 0}get _profiles(){const e=this._entity?.attributes;return Array.isArray(e?.profiles)&&e.profiles.length?e.profiles:Array.isArray(e?.plan)?[{id:"",name:"",plan:e.plan}]:[]}get _tabs(){const e=this._profiles;return 1!==e.length||e[0].id?[...e,{id:Pe,name:this._t.disabled,plan:[]}]:e}get _viewingDisabled(){return this._viewed?.id===Pe}get _activeId(){return this._entity?.attributes?.active_profile??this._profiles[0]?.id??""}get _viewed(){const e=this._view??this._activeId;return this._tabs.find(t=>t.id===e)??this._profiles[0]}get _viewingActive(){return this._viewed?.id===this._activeId}get _saved(){return this._viewed?.plan??[]}get _plan(){return this._draft??this._saved}get _dirty(){return null!==this._draft&&!be(this._draft,this._saved)}_edit(e){this._error="",this._draft=be(e,this._saved)?null:e}async _call(e,t){if(!this.hass||!this._config.entity)return!1;this._busy=!0,this._error="";try{return await this.hass.callService(Se,e,t,{entity_id:this._config.entity}),!0}catch(e){return this._error=e?.message??String(e),!1}finally{this._busy=!1}}_percentAt(e){const t=this.renderRoot.querySelector(".bar").getBoundingClientRect();return(e-t.left)/t.width*100}_dragStart(e,t){e.preventDefault(),e.stopPropagation(),e.currentTarget.setPointerCapture(e.pointerId),this._dragging=t}_dragMove(e){if(null===this._dragging)return;const t=$e(this._plan,this._dragging,this._percentAt(e.clientX),this._step);t!==this._plan&&this._edit(t)}_dragEnd(e){null!==this._dragging&&(e.currentTarget.releasePointerCapture?.(e.pointerId),this._dragging=null)}_handleKey(e,t){const i={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(!i)return;e.preventDefault();const r=e.shiftKey?1:this._step;this._edit($e(this._plan,t,this._plan[t].to+i*r,r))}_select(e){this._selected=this._selected===e?null:e}_split(){null!==this._selected&&this._edit(function(e,t,i){if(!xe(e,t))return e;const r=ge(e,t),s=e[t].to;let n=Math.round((r+s)/2/i)*i;n=Math.min(s-5,Math.max(r+5,n));const a=fe(e);return a.splice(t,0,{...e[t],to:n}),a}(this._plan,this._selected,this._step))}_delete(){if(null===this._selected)return;const e=function(e,t){if(e.length<=1)return e;const i=fe(e);return i.splice(t,1),i[i.length-1].to=100,i}(this._plan,this._selected);this._selected=Math.min(this._selected,e.length-1),this._edit(e)}_cancel(){this._draft=null,this._error="",null!==this._selected&&this._selected>=this._saved.length&&(this._selected=null)}async _save(){const e=this._draft,t=this._viewed;if(!e||!t)return;const i={plan:e};if(t.id&&(i.profile=t.id),!await this._call("set_plan",i))return;const r=Date.now();for(;!be(e,this._saved)&&Date.now()-r<3e3;)await new Promise(e=>setTimeout(e,100));this._draft===e&&(this._draft=null)}_viewProfile(e){this._dirty||(this._view=e===this._activeId?null:e,this._draft=null,this._selected=null,this._ask=null,this._error="")}_open(e){this._error="",this._ask=this._ask===e?null:e,this._name="rename"===e?this._viewed?.name??"":""}async _activate(e){const t=this._viewed;if(!t)return;const i={profile:t.id};e>0&&(i.hours=e),await this._call("select_profile",i)&&(this._ask=null,this._view=null)}async _keepActive(){await this._call("select_profile",{profile:this._activeId})}async _submitName(e){e.preventDefault();const t=this._name.trim();t&&("add"===this._ask?await this._call("add_profile",{name:t})&&(this._pendingView=t.replace(/\s+/g," "),this._selected=null,this._ask=null):"rename"===this._ask&&this._viewed&&await this._call("rename_profile",{profile:this._viewed.id,name:t})&&(this._ask=null))}async _removeProfile(){this._viewed&&await this._call("remove_profile",{profile:this._viewed.id})&&(this._ask=null,this._view=null,this._selected=null)}render(){const e=this._t;if(!this._config.entity)return this._message(e.no_entity);const t=this._entity;if(!t)return this._message(ce(e.not_found,{entity:this._config.entity}));if(!Array.isArray(t.attributes?.plan)||!t.attributes.plan.length)return this._message(ce(e.wrong_entity,{entity:this._config.entity}));const i=this._plan,r=Number(t.attributes.battery_level),s=null!=t.attributes.battery_level&&Number.isFinite(r),n=this._config.title??String(t.attributes.friendly_name??"").replace(/\s*(Charging mode|Mod de încărcare)$/i,""),a=this._viewingActive?t.attributes.active_segment:null,o=t.state,l="off"===o&&!0===t.attributes.outside_hours,d=t.attributes.next_start,c=l?d?ce(e.scheduled_at,{time:d}):e.outside_hours:"pv_min"===o?(h=t.attributes.plan[t.attributes.active_segment],`${h?.min_current??6}A + PV`):he.includes(o)?e.mode[o]:e.status[o]??o;var h;const p=null!==this._selected&&this._selected<i.length?this._selected:null,u=this._chargerPower(),m={solar:e.from_solar,grid:e.from_grid}[t.attributes.power_source]??"";return I`
      <ha-card>
        <div class="header">
          <div class="title">${n||e.card_name}</div>
          ${u?I`<div
                class="power"
                data-source=${t.attributes.power_source??"none"}
                title="${e.charger_power}${m?` · ${m}`:""}"
                aria-label="${e.charger_power}: ${u}${m?`, ${m}`:""}"
              >
                <ha-icon icon="mdi:ev-station"></ha-icon>${u}
              </div>`:B}
          <div class="status" data-mode=${o} title=${"pv_min"===o?e.mode.pv_min:""}>
            ${l?I`<ha-icon icon="mdi:clock-outline"></ha-icon>`:he.includes(o)?I`<ha-icon .icon=${Ce[o]}></ha-icon>`:B}
            <span>${c}</span>
          </div>
        </div>

        ${this._renderProfiles()}
        ${this._viewingDisabled?I`<div class="disabled-note">
              <ha-icon icon="mdi:hand-back-right-off-outline"></ha-icon>
              <span>${e.disabled_help}</span>
            </div>
            ${this._renderTools(null)}`:this._renderBar(i,p,a,s,r,!0===t.attributes.battery_stale)}
        ${this._error?I`<div class="error" role="alert">${this._error}</div>`:B}
        ${this._dirty?I`<div class="footer">
              <span class="unsaved">${e.unsaved}</span>
              <button class="btn" ?disabled=${this._busy} @click=${this._cancel}>${e.cancel}</button>
              <button class="btn primary" ?disabled=${this._busy} @click=${this._save}>
                ${this._busy?e.saving:e.save}
              </button>
            </div>`:B}
      </ha-card>
    `}_renderBar(e,t,i,r,s,n){const a=this._t,o=Me(e,8),l=Me(e,10),d=Me(e,13);return I`
        <div class="bar-wrap">
          ${r?I`<div class="soc ${n?"stale":""}" style="left:${Math.min(100,Math.max(0,s))}%">
                <span class="soc-label" title=${n?a.battery_stale:""}
                  >${a.battery} ${Math.round(s)}%</span
                >
              </div>`:B}
          <div class="bar">
            ${e.map((r,s)=>{const n=ge(e,s),o=r.to-n;return I`<button
                class="segment ${t===s?"selected":""} ${this._draft||i!==s?"":"active"}"
                data-mode=${r.mode}
                style="left:${n}%;width:${o}%"
                title="${n}% – ${r.to}% · ${a.mode[r.mode]}${this._fastLabel(r)?` · max ${this._fastLabel(r)}`:""}${r.grid_allowance?` · ${r.grid_allowance>0?"+":"−"}${Math.abs(r.grid_allowance)}W`:""}${r.start&&r.end?` · ${this._hoursLabel(r)}`:""}"
                aria-pressed=${t===s}
                @click=${()=>this._select(s)}
              >
                ${r.start&&r.end?I`<span class="clock" aria-hidden="true"></span>`:B}
                <ha-icon .icon=${Ce[r.mode]}></ha-icon>
                ${["wide","compact","tiny"].map(e=>I`<span class="seg-label ${e}">
                    ${this._segmentLabel(r,e).map(e=>I`<span>${e}</span>`)}
                  </span>`)}
              </button>`})}
            ${e.slice(0,-1).map((t,i)=>I`<div
                class="handle ${this._dragging===i?"dragging":""} ${o[i]?"low":""} ${l[i]?"low-n":""} ${d[i]?"low-xs":""}"
                style="left:${t.to}%"
                role="slider"
                tabindex="0"
                aria-label=${ce(a.boundary,{a:i+1,b:i+2})}
                aria-valuemin=${ge(e,i)+1}
                aria-valuemax=${e[i+1].to-1}
                aria-valuenow=${t.to}
                aria-valuetext="${t.to}%"
                @pointerdown=${e=>this._dragStart(e,i)}
                @pointermove=${this._dragMove}
                @pointerup=${this._dragEnd}
                @pointercancel=${this._dragEnd}
                @keydown=${e=>this._handleKey(e,i)}
              >
                <span class="grip"></span>
                <span class="thumb">${t.to}</span>
              </div>`)}
          </div>
          <div class="axis ${o.includes(1)?"two-rows":""} ${l.includes(1)?"two-rows-n":""} ${d.includes(1)?"two-rows-xs":""}">
            ${[0,25,50,75,100].map(e=>I`<span style="left:${e}%">${e}</span>`)}
          </div>
        </div>

        ${this._renderTools(e)}
        ${null!==t?this._renderPanel(e,t):B}
    `}_renderTools(e){const t=this._t,i=this._profiles,r=this._dirty,s=Boolean(this._viewed)&&!(1===i.length&&!i[0].id),n=this._viewingDisabled,a=(e,t)=>I`<li><ha-icon .icon=${e}></ha-icon><span>${t}</span></li>`;return I`
      <div class="tools">
        <span class="tool-group">
          ${s?I`<button
                  class="icon-btn small"
                  aria-label=${t.rename_profile}
                  title=${t.rename_profile}
                  ?disabled=${n}
                  @click=${()=>this._open("rename")}
                >
                  <ha-icon icon="mdi:pencil-outline"></ha-icon>
                </button>
                <button
                  class="icon-btn small"
                  aria-label=${t.delete_profile}
                  title=${t.delete_profile}
                  ?disabled=${n||i.length<=1}
                  @click=${()=>this._open("delete")}
                >
                  <ha-icon icon="mdi:trash-can-outline"></ha-icon>
                </button>
                <button
                  class="icon-btn small"
                  aria-label=${t.add_profile}
                  title=${r?t.save_first:t.add_profile}
                  ?disabled=${r||i.length>=8}
                  @click=${()=>this._open("add")}
                >
                  <ha-icon icon="mdi:plus"></ha-icon>
                </button>`:B}
        </span>
        <button
          class="icon-btn small info-btn"
          aria-label=${t.info}
          title=${t.info}
          aria-expanded=${this._info}
          @click=${()=>this._info=!this._info}
        >
          <ha-icon icon="mdi:information-outline"></ha-icon>
        </button>
      </div>
      ${this._info?I`<div class="info">
            ${e?I`<p>${t.info_drag}</p>
                  <p>${ce(t.info_ranges,{n:e.length,max:10,min:5})}</p>`:B}
            ${s?I`<ul>
                  ${a("mdi:pencil-outline",t.info_rename)} ${a("mdi:trash-can-outline",t.info_delete)}
                  ${a("mdi:plus",ce(t.info_add,{max:8}))}
                </ul>`:B}
          </div>`:B}
    `}_renderProfiles(){const e=this._t,t=this._profiles,i=this._tabs,r=this._viewed;if(!r||1===t.length&&!t[0].id)return B;const s=this._entity.attributes,n=this._dirty,a=i.find(e=>e.id===s.revert_to),o=r.id===Pe;return I`
      <div class="profiles">
        <div class="tabs" role="tablist" aria-label=${e.profiles}>
          ${i.map(t=>{const i=t.id===this._activeId;return I`<button
              class="tab ${t.id===r.id?"viewed":""} ${t.id===Pe?"off":""}"
              role="tab"
              aria-selected=${t.id===r.id}
              ?disabled=${n&&t.id!==r.id}
              title=${n&&t.id!==r.id?e.save_first:t.name}
              @click=${()=>this._viewProfile(t.id)}
            >
              ${i?I`<span class="live" role="img" aria-label=${e.profile_active} title=${e.profile_active}></span>`:B}
              <span class="tab-name">${t.name}</span>
            </button>`})}
        </div>

        ${a&&s.revert_at?I`<div class="notice">
              <ha-icon icon="mdi:timer-outline"></ha-icon>
              <span
                >${ce(e.until,{time:this._formatTime(s.revert_at),name:a.name})}</span
              >
              <button class="btn slim" ?disabled=${this._busy} @click=${this._keepActive}>${e.keep}</button>
            </div>`:B}
        ${this._viewingActive||"duration"===this._ask?B:I`<div class="notice">
              <span>${o?"":ce(e.editing_inactive,{name:r.name})}</span>
              <button
                class="btn slim primary"
                ?disabled=${n}
                title=${n?e.save_first:""}
                @click=${()=>this._open("duration")}
              >
                ${o?e.disable:e.activate}
              </button>
            </div>`}
        ${this._renderAsk(r)}
      </div>
    `}_renderAsk(e){const t=this._t,i=I`<button class="btn slim" @click=${()=>this._ask=null}>${t.cancel}</button>`;if("duration"===this._ask)return I`<div class="ask">
        <div class="ask-text">
          ${e.id===Pe?t.disable_for:ce(t.activate_for,{name:e.name})}
        </div>
        <div class="row">
          <button class="btn slim primary" ?disabled=${this._busy} @click=${()=>this._activate(0)}>
            <ha-icon icon="mdi:infinity"></ha-icon>${t.forever}
          </button>
          <button class="btn slim end" @click=${()=>this._ask=null}>${t.cancel}</button>
        </div>
        <div class="chips hours">
          ${ze.filter(e=>e>0).map(e=>I`<button
              class="hour ${e>12?"twice":""}"
              style="--turn:${Math.min(e,12)/12}turn"
              ?disabled=${this._busy}
              @click=${()=>this._activate(e)}
            >
              ${ce(t.n_hours,{n:e})}
            </button>`)}
        </div>
      </div>`;if("add"===this._ask||"rename"===this._ask){const e="add"===this._ask?t.add_profile:t.rename_profile;return I`<form class="ask" @submit=${this._submitName}>
        <label class="ask-text" for="profile-name">${e}</label>
        <div class="row">
          <input
            id="profile-name"
            class="text"
            type="text"
            maxlength="40"
            placeholder=${t.profile_name}
            .value=${this._name}
            @input=${e=>this._name=e.target.value}
          />
          <button class="btn slim primary" type="submit" ?disabled=${this._busy||!this._name.trim()}>
            ${"add"===this._ask?t.add:t.rename}
          </button>
          ${i}
        </div>
      </form>`}return"delete"===this._ask?I`<div class="ask">
        <div class="ask-text">${ce(t.confirm_delete,{name:e.name})}</div>
        <div class="row">
          <button class="btn slim danger" ?disabled=${this._busy} @click=${this._removeProfile}>
            ${t.delete_profile}
          </button>
          ${i}
        </div>
      </div>`:B}updated(e){!e.has("_ask")||"add"!==this._ask&&"rename"!==this._ask||this.renderRoot.querySelector("#profile-name")?.focus()}_formatTime(e){const t=new Date(e);if(Number.isNaN(t.getTime()))return e;const i=t.toDateString()===(new Date).toDateString();return t.toLocaleString(this._lang,{...i?{}:{weekday:"short"},hour:"2-digit",minute:"2-digit"})}_chargerPower(){const e=this._entity?.attributes?.charger_power_entity,t=e?this.hass?.states[e]:void 0;if(!t)return null;const i=Number(t.state);if(""===t.state||!Number.isFinite(i))return null;return`${("W"===t.attributes?.unit_of_measurement?i/1e3:i).toLocaleString(this._lang,{minimumFractionDigits:1,maximumFractionDigits:1})} kW`}_fastLabel(e,t=!1){if("fast"!==e.mode)return null;const i=this._entity?.attributes,r=function(e,t,i){const r=t||null,s=null!=e.current?Math.min(e.current,r??e.current):r;if(null==s)return null;const n=e.charge_mode?_e[e.charge_mode]:i;return{amps:s,kw:n?230*s*n/1e3:null}}(e,i?.max_current,i?.phases);return r?null==r.kw?`${r.amps}A`:`${r.kw.toLocaleString(this._lang,{maximumFractionDigits:t?0:1})}kW`:null}_segmentLabel(e,t){const i=this._t;if("pv_min"===e.mode){const i=`${e.min_current??6}A`;return"wide"===t?["PV +",`min ${i}`]:["PV",i]}const r=this._fastLabel(e,"tiny"===t);if(r)return"tiny"===t?[r]:"wide"===t?[i.mode_short.fast,`max ${r}`]:[i.mode_tiny.fast,r];const s=null!=e.current?[`${e.current}A`]:[];return"tiny"===t?s:["wide"===t?i.mode_short[e.mode]:i.mode_tiny[e.mode],...s]}get _allowanceModes(){return this._entity?.attributes?.grid_allowance_modes??[]}_renderPanel(e,t){const i=this._t,r=e[t],s=ge(e,t),n=ye(r.mode),a=this._entity?.attributes?.charge_mode_options??[],o=a.length>0&&"off"!==r.mode,l=this._allowanceModes.includes(r.mode)||null!=r.grid_allowance,d=r.charge_mode&&!a.includes(r.charge_mode)?[...a,r.charge_mode]:a;return I`
      <div class="panel">
        <div class="panel-head">
          <div class="swatch" data-mode=${r.mode}>
            <ha-icon .icon=${Ce[r.mode]}></ha-icon>
          </div>
          <div class="panel-title">
            <div class="range">${s}% – ${r.to}%</div>
            <div class="sub">
              ${i.mode[r.mode]}${r.start&&r.end?` · ${this._hoursLabel(r)}`:""}
            </div>
          </div>
          <button class="icon-btn" aria-label=${i.close} title=${i.close} @click=${()=>this._selected=null}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>

        <div class="label">${i.mode_label}</div>
        <div class="chips" role="radiogroup" aria-label=${i.mode_label}>
          ${this._offeredModes(r.mode).map(s=>I`<button
              class="chip ${r.mode===s?"on":""}"
              data-mode=${s}
              role="radio"
              aria-checked=${r.mode===s}
              @click=${()=>this._edit(function(e,t,i,r=me){const s=fe(e),n=s[t],a={to:n.to,mode:i};return"pv_min"===i&&(a.min_current=n.min_current??6),"fast"!==i&&"grid_pv"!==i||null==n.current||(a.current=n.current),"off"!==i&&n.charge_mode&&(a.charge_mode=n.charge_mode),pe(i)&&n.start&&n.end&&(a.start=n.start,a.end=n.end),n.grid_allowance&&me.includes(i)&&r.includes(i)&&(a.grid_allowance=n.grid_allowance),s[t]=a,s}(e,t,s,this._allowanceModes))}
            >
              <span class="dot"></span>${i.mode[s]}
            </button>`)}
        </div>
        <div class="help">${i.mode_help[r.mode]}</div>

        ${o||n||l?I`<div class="fields">
              ${o?I`<label class="field">
                    <span class="label">${i.charge_mode}</span>
                    <select
                      @change=${i=>this._edit(function(e,t,i){if("off"===e[t].mode)return e;const r=fe(e);return i?r[t].charge_mode=i:delete r[t].charge_mode,r}(e,t,i.target.value))}
                    >
                      <option value="" ?selected=${!r.charge_mode}>${i.charge_mode_keep}</option>
                      ${d.map(e=>I`<option value=${e} ?selected=${r.charge_mode===e}>
                          ${i.charge_mode_option[e]??e}
                        </option>`)}
                    </select>
                  </label>`:B}
              ${n?I`<label class="field">
                    <span class="label">${"min_current"===n?i.min_current:i.current}</span>
                    <input
                      type="number"
                      inputmode="numeric"
                      min=${6}
                      max=${32}
                      step="1"
                      placeholder=${"current"===n?i.current_placeholder:""}
                      .value=${null!=r[n]?String(r[n]):""}
                      @change=${i=>this._edit(function(e,t,i){const r=ye(e[t].mode);if(!r)return e;const s=fe(e),n=Math.round(Number(i));return""!==i.trim()&&Number.isFinite(n)?s[t][r]=Math.min(32,Math.max(6,n)):"min_current"===r?s[t].min_current=6:delete s[t].current,s}(e,t,i.target.value))}
                    />
                  </label>`:B}
              ${l?I`<label class="field">
                    <span class="label"
                      >${i.grid_allowance}<button
                        type="button"
                        class="hint-btn"
                        aria-label=${i.info}
                        title=${i.info}
                        aria-expanded=${this._allowanceInfo}
                        @click=${e=>{e.preventDefault(),this._allowanceInfo=!this._allowanceInfo}}
                      >
                        <ha-icon icon="mdi:information-outline"></ha-icon></button
                    ></span>
                    <input
                      type="number"
                      inputmode="numeric"
                      min=${-1e3}
                      max=${ue}
                      step="10"
                      placeholder="0"
                      .value=${r.grid_allowance?String(r.grid_allowance):""}
                      @change=${i=>this._edit(function(e,t,i){if(!me.includes(e[t].mode))return e;const r=fe(e),s=Math.round(Number(i));return""!==i.trim()&&Number.isFinite(s)&&0!==s?r[t].grid_allowance=Math.min(ue,Math.max(-1e3,s)):delete r[t].grid_allowance,r}(e,t,i.target.value))}
                    />
                  </label>`:B}
            </div>`:B}
        ${"current"===n?I`<span class="help">${ce(i.current_hint,{min:6,max:32})}</span>`:B}
        ${l&&this._allowanceInfo?I`<span class="help">${ce(i.grid_allowance_hint,{max:ue})}</span>`:B}

        ${pe(r.mode)?this._renderHours(e,t):B}

        <div class="actions">
          <button class="btn" ?disabled=${!xe(e,t)} @click=${this._split}>
            <ha-icon icon="mdi:arrow-split-vertical"></ha-icon>${i.split}
          </button>
          <button class="btn danger" ?disabled=${e.length<=1} @click=${this._delete}>
            <ha-icon icon="mdi:trash-can-outline"></ha-icon>${i.delete}
          </button>
          <button class="btn close" @click=${()=>this._selected=null}>
            <ha-icon icon="mdi:close"></ha-icon>${i.close}
          </button>
        </div>
      </div>
    `}_offeredModes(e){const t=!0===this._entity?.attributes?.supports_schedule;return he.filter(i=>"schedule"!==i||t||"schedule"===e)}_hoursLabel(e){const t=this._t,i=e=>"sunrise"===e?t.sunrise:"sunset"===e?t.sunset:e;return`${i(e.start)} – ${i(e.end)}`}_renderHours(e,t){const i=this._t,r=e[t],s=r.start&&r.end?"sunrise"===r.start&&"sunset"===r.end?"sun":"custom":"all",n="custom"===s,a={start:r.start??we.start,end:r.end??we.end},o=i=>{const r=ke(e,t,{...a,...i});r===e?this.requestUpdate():this._edit(r)},l=i=>"all"===i?this._edit(ke(e,t,null)):"sun"===i?this._edit(ke(e,t,{start:"sunrise",end:"sunset"})):void this._edit(ke(e,t,"sun"===s?we:a)),d=(e,t)=>{const r=a[e],s="sunrise"===r||"sunset"===r?r:"time";return I`<label class="field">
        <span class="label">${t}</span>
        <span class="moment">
          <select
            aria-label=${t}
            @change=${t=>{const i=t.target.value;o({[e]:"time"===i?we[e]:i})}}
          >
            <option value="time" ?selected=${"time"===s}>${i.at_time}</option>
            <option value="sunrise" ?selected=${"sunrise"===s}>${i.sunrise}</option>
            <option value="sunset" ?selected=${"sunset"===s}>${i.sunset}</option>
          </select>
          ${"time"===s?I`<input
                type="time"
                aria-label=${t}
                .value=${r}
                @change=${t=>{const i=t.target.value.slice(0,5);i&&o({[e]:i})}}
              />`:B}
        </span>
      </label>`};return I`
      <div class="fields">
        <label class="field">
          <span class="label">${i.hours}</span>
          <select @change=${e=>l(e.target.value)}>
            <option value="all" ?selected=${"all"===s}>${i.hours_all}</option>
            <option value="sun" ?selected=${"sun"===s}>${i.hours_sun}</option>
            <option value="custom" ?selected=${n}>${i.hours_custom}</option>
          </select>
        </label>
        ${n?I`${d("start",i.hours_from)}${d("end",i.hours_to)}`:B}
      </div>
    `}_message(e){return I`<ha-card><div class="message">${e}</div></ha-card>`}}Ne.properties={hass:{attribute:!1},_config:{state:!0},_draft:{state:!0},_selected:{state:!0},_view:{state:!0},_ask:{state:!0},_name:{state:!0},_info:{state:!0},_allowanceInfo:{state:!0},_busy:{state:!0},_error:{state:!0}},Ne.styles=((e,...t)=>{const r=1===e.length?e[0]:t.reduce((t,i,r)=>t+(e=>{if(!0===e._$cssResult$)return e.cssText;if("number"==typeof e)return e;throw Error("Value passed to 'css' function must be a 'css' function result: "+e+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(i)+e[r+1],e[0]);return new s(r,e,i)})`
    :host {
      --ev-fast: #e5484d;
      --ev-grid-pv: #3b82f6;
      --ev-pv-min: #43a047;
      --ev-pv-only: #f5b83d;
      --ev-schedule: #0d9488;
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
    [data-mode='schedule'] { --mode: var(--ev-schedule); --on-mode: #fff; }
    [data-mode='off'] { --mode: var(--ev-off); --on-mode: #fff; }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px 12px;
      margin-bottom: 12px;
    }
    .title {
      flex: 1 1 3em;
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

    /* Top margin leaves room for the battery label above the bar. */
    .bar-wrap {
      position: relative;
      padding: 0 2px;
      margin-top: 30px;
      container: bar / inline-size;
    }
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
      gap: 1px;
      margin: 0;
      padding: 0 2px;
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
    .segment:focus-visible, .chip:focus-visible, .btn:focus-visible,
    .icon-btn:focus-visible, .hint-btn:focus-visible, input:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    /* What a range shows depends on its real width, not on its share of the
       bar: the same 20 % is roomy on a desktop and tight on a phone. */
    .segment { container-type: inline-size; }
    .segment ha-icon { --mdc-icon-size: 18px; display: none; }
    .seg-label {
      display: none;
      flex-direction: column;
      align-items: center;
      max-width: 100%;
      font-size: 0.75em;
      font-weight: 600;
      line-height: 1.15;
      white-space: nowrap;
    }
    @container (min-width: 18px) {
      .segment ha-icon { display: block; }
      .seg-label.tiny { display: flex; }
    }
    @container (min-width: 34px) {
      .seg-label.tiny { display: none; }
      .seg-label.compact { display: flex; }
    }
    @container (min-width: 72px) {
      .seg-label.compact { display: none; }
      .seg-label.wide { display: flex; }
    }

    /* A limit: a thin line across the bar, which lets taps through to the
       ranges on either side, and a thumb under the bar to drag it by. */
    .handle {
      position: absolute;
      top: -4px;
      bottom: -4px;
      width: 0;
      z-index: 2;
      pointer-events: none;
    }
    .grip {
      position: absolute;
      top: 0;
      bottom: 0;
      left: -3px;
      width: 6px;
      border-radius: 3px;
      background: var(--card-background-color, #fff);
      border: 1px solid var(--secondary-text-color, #888);
      box-sizing: border-box;
    }
    .thumb {
      position: absolute;
      top: calc(100% + 2px);
      /* Just under 10 % of the bar, so limits 10 % apart fit side by side. */
      --thumb: clamp(28px, 10cqi - 2px, 33px);
      left: calc(var(--thumb) / -2);
      width: var(--thumb);
      height: 26px;
      display: grid;
      place-items: center;
      box-sizing: border-box;
      border-radius: 13px;
      border: 1px solid var(--secondary-text-color, #888);
      font-size: 0.8em;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
      background: var(--card-background-color, #fff);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      cursor: ew-resize;
      touch-action: none;
      pointer-events: auto;
      user-select: none;
      -webkit-user-select: none;
    }
    /* Limits close together put every other thumb on a second row. */
    .handle.low .thumb { top: calc(100% + 30px); }
    .handle.low .grip { bottom: -30px; }
    .thumb:hover, .handle.dragging .thumb, .handle:focus-visible .thumb {
      color: var(--card-background-color, #fff);
      background: var(--primary-text-color);
    }
    .handle:focus-visible { outline: none; }
    .handle:focus-visible .thumb {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .handle.dragging .grip { background: var(--primary-text-color); }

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

    /* Last known level, the car's sensor being unavailable: greyed out. */
    .soc.stale::before { border-top-color: var(--ev-off); }
    .soc.stale::after { border-bottom-color: var(--ev-off); }
    .soc.stale .soc-label { pointer-events: auto; color: #fff; background: var(--ev-off); }

    .axis {
      position: relative;
      height: 28px;
      margin-top: 36px;
      font-size: 0.72em;
      color: var(--secondary-text-color);
    }
    .axis.two-rows { margin-top: 64px; }
    /* On a phone-width bar the same thumbs are closer together, so more of
       them need the second row. */
    @container bar (max-width: 420px) {
      .handle.low .thumb { top: calc(100% + 2px); }
      .handle.low .grip { bottom: 0; }
      .handle.low-n .thumb { top: calc(100% + 30px); }
      .handle.low-n .grip { bottom: -30px; }
      .axis.two-rows { margin-top: 36px; }
      .axis.two-rows-n { margin-top: 64px; }
    }
    @container bar (max-width: 279px) {
      .handle.low-n .thumb { top: calc(100% + 2px); }
      .handle.low-n .grip { bottom: 0; }
      .handle.low-xs .thumb { top: calc(100% + 30px); }
      .handle.low-xs .grip { bottom: -30px; }
      .axis.two-rows-n { margin-top: 36px; }
      .axis.two-rows-xs { margin-top: 64px; }
    }
    .axis span { position: absolute; transform: translateX(-50%); }
    .axis span:first-child { transform: none; }
    .axis span:last-child { transform: translateX(-100%); }

    .tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .tool-group { display: inline-flex; gap: 2px; margin-left: -6px; }
    .info-btn { margin-right: -6px; }
    .disabled-note + .tools { margin-top: 8px; }
    .info-btn[aria-expanded='true'] { color: var(--primary-color); }
    .info {
      margin-top: 6px;
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 0.85em;
      line-height: 1.4;
      color: var(--secondary-text-color);
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
    }
    .info p { margin: 0 0 8px; }
    .info ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
    .info li { display: flex; align-items: center; gap: 8px; }
    .info ha-icon { --mdc-icon-size: 18px; flex: none; }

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
    .hint-btn {
      /* Padding for the tap target, taken back by the margin so the label keeps its height. */
      margin: -8px -6px -8px 0;
      padding: 8px 6px;
      border: 0;
      background: none;
      color: inherit;
      cursor: pointer;
      vertical-align: middle;
      line-height: 0;
    }
    .hint-btn ha-icon { --mdc-icon-size: 16px; }
    .hint-btn[aria-expanded='true'] { color: var(--primary-color); }
    .fields { display: flex; flex-wrap: wrap; gap: 14px 20px; margin-top: 14px; }
    .field { display: block; }
    input, select {
      box-sizing: border-box;
      height: 40px;
    }
    select {
      min-width: 150px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-weight: 500;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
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
    /* Stays at the right, also when the row wraps on a phone. */
    .actions .btn.close { flex: none; margin-left: auto; }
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

    /* Live charger power, top right of the range panel. */
    .power {
      display: inline-flex;
      min-height: 26px;
      box-sizing: border-box;
      align-items: center;
      gap: 4px;
      flex: none;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.9em;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
      border: 1px solid var(--divider-color, #444);
    }
    .power ha-icon { --mdc-icon-size: 16px; }
    /* While charging, the colour says where the energy comes from. The same
       theme colours Home Assistant uses for a full battery and an active state. */
    .power[data-source='solar'] { --source: var(--state-sensor-battery-high-color, #43a047); }
    .power[data-source='grid'] { --source: var(--state-active-color, #f5b83d); }
    .power[data-source='solar'], .power[data-source='grid'] {
      color: var(--source);
      border-color: color-mix(in srgb, var(--source) 60%, transparent);
    }

    /* A range limited to hours of the day carries a small clock mark. */
    .clock {
      position: absolute;
      top: 4px;
      right: 5px;
      width: 9px;
      height: 9px;
      box-sizing: border-box;
      border: 1.5px solid var(--on-mode);
      border-radius: 50%;
      opacity: 0.9;
    }
    .clock::after {
      content: '';
      position: absolute;
      left: 2.5px;
      top: 0.5px;
      width: 2px;
      height: 3px;
      border-left: 1.5px solid var(--on-mode);
      border-bottom: 1.5px solid var(--on-mode);
      box-sizing: border-box;
    }
    .moment { display: inline-flex; gap: 6px; flex-wrap: wrap; }
    .moment select { min-width: 0; }
    input[type='time'] { width: auto; font-size: 1em; font-weight: 500; }
    .disabled-note {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      margin-top: 14px;
      padding: 14px;
      border: 1px dashed var(--divider-color, #444);
      border-radius: 12px;
      font-size: 0.92em;
      color: var(--secondary-text-color);
    }
    .disabled-note ha-icon { flex: none; --mdc-icon-size: 22px; }
    .tab.off .live { background: var(--ev-off); }

    /* Profiles */
    .tabs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--divider-color, #444);
      font: inherit;
      font-size: 0.88em;
      font-weight: 500;
      color: var(--secondary-text-color);
      background: transparent;
      cursor: pointer;
    }
    .tab.viewed {
      color: var(--primary-text-color);
      border-color: var(--primary-color, #03a9f4);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
    }
    .tab:disabled { opacity: 0.45; cursor: default; }
    .tab:focus-visible, select:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    .tab-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .live { width: 8px; height: 8px; flex: none; border-radius: 50%; background: var(--ev-pv-min); }
    .icon-btn.small { width: 32px; height: 32px; background: transparent; }
    .icon-btn.small ha-icon { --mdc-icon-size: 18px; }
    .icon-btn:disabled { opacity: 0.35; cursor: default; }
    .notice, .ask {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      font-size: 0.88em;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, transparent);
    }
    .notice { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
    .notice > span { flex: 1 1 12em; }
    .notice ha-icon { --mdc-icon-size: 18px; flex: none; }
    .ask-text { display: block; margin-bottom: 8px; font-weight: 500; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .btn.slim { padding: 6px 12px; font-size: 0.95em; }
    .btn.end { margin-left: auto; }
    /* One row also on a phone: the faces shrink before they wrap. */
    .chips.hours { margin-top: 10px; gap: 6px 10px; flex-wrap: nowrap; padding: 4px; }
    .hour {
      --fill: var(--secondary-background-color, #2a2a2a);
      flex: 0 1 46px;
      min-width: 0;
      aspect-ratio: 1;
      padding: 0;
      border: 3px solid transparent;
      border-radius: 50%;
      font: inherit;
      font-size: 0.85em;
      font-weight: 600;
      white-space: nowrap;
      color: var(--primary-text-color);
      /* The ring is the border: grey all round, the elapsed part on top. */
      background:
        linear-gradient(var(--fill), var(--fill)) padding-box,
        conic-gradient(var(--primary-color, #03a9f4) var(--turn), var(--divider-color, #444) 0) border-box;
      cursor: pointer;
    }
    /* More than once round the clock: a second ring outside the first. */
    .hour.twice {
      box-shadow: 0 0 0 2px var(--fill), 0 0 0 4px var(--primary-color, #03a9f4);
    }
    .hour:disabled { opacity: 0.45; cursor: default; }
    .hour:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 5px; }
    .chip.plain { padding: 6px 12px; }
    .chip:disabled { opacity: 0.45; cursor: default; }
    input.text { flex: 1 1 10em; width: auto; min-width: 0; font-weight: 500; font-size: 1em; }
  `;class Te extends ne{constructor(){super(...arguments),this._config={}}setConfig(e){this._config=e}render(){const e=de(this.hass?.locale?.language??this.hass?.language),t={entity:e.editor_entity,title:e.editor_title,step:e.editor_step},i=[{name:"entity",required:!0,selector:{entity:{filter:{integration:Se,domain:"sensor"}}}},{name:"title",selector:{text:{}}},{name:"step",selector:{number:{min:1,max:25,step:1,mode:"box"}}}];return I`<ha-form
      .hass=${this.hass}
      .data=${this._config}
      .schema=${i}
      .computeLabel=${e=>t[e.name]??e.name}
      @value-changed=${this._changed}
    ></ha-form>`}_changed(e){e.stopPropagation(),this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:e.detail.value},bubbles:!0,composed:!0}))}}Te.properties={hass:{attribute:!1},_config:{state:!0}},customElements.get(Ee)||customElements.define(Ee,Ne),customElements.get(`${Ee}-editor`)||customElements.define(`${Ee}-editor`,Te);const Ue=de("en"),De=window.customCards??=[];De.some(e=>e.type===Ee)||De.push({type:Ee,name:Ue.card_name,description:Ue.card_description,preview:!1,documentationURL:"https://github.com/nmatei/ha-ev-charging-dynamic-power"});
