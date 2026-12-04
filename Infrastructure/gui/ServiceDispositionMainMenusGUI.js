import { mesurerTexteAvecEspacement } from "../../Domain/interface/EspacementGrasProportionnel.js";
import { decouperTexteEnLigne } from "./ServicePositionnementEnLigneGUI.js";

const enfants = c => c?.children ?? [];
function chercher(c, nom) {
    if (c?.name === nom) return c;
    for (const e of enfants(c)) { const r = chercher(e, nom); if (r) return r; }
    return null;
}
function textes(c) {
    return c?.getClassName?.() === "TextBlock" ? [c] : enfants(c).flatMap(textes);
}
function reference(c, p) {
    const u = c?.[`_${p}`];
    if (Number.isFinite(u?.value)) return { valeur: u.value, px: u.isPixel };
    const s = String(c?.[p] ?? "0px");
    return { valeur: parseFloat(s) / (s.endsWith("%") ? 100 : 1), px: !s.endsWith("%") };
}
export function pixels(ref, parent, ratio) { return ref.px ? ref.valeur * ratio : ref.valeur * parent; }
export function largeurMenu({base, facteur, requise, disponible}) {
    return Math.max(1, Math.min(disponible, Math.max(base * facteur, requise)));
}

/** Stratégie du menu actif uniquement. Toutes les valeurs repartent des références. */
export class ServiceDispositionMainMenusGUI {
    constructor({texture}) {
        this.texture = texture;
        this.menu = texture.getControlByName("MainMenuRect");
        this.pile = chercher(this.menu, "MainStaPan");
        this.quitter = chercher(this.menu, "FermBtn");
        this.bas = chercher(this.menu, "BotGrid");
        this.ctx = document.createElement("canvas").getContext("2d");
        this.facteur = 1;
        if (!this.menu || !this.pile || !this.ctx) return;
        this.refLargeur = reference(this.menu,"width");
        this.refPile = {top:reference(this.pile,"top"),height:reference(this.pile,"height"),width:reference(this.pile,"width"),spacing:Number(this.pile.spacing)||0};
        this.refQuitter = this.quitter && {width:reference(this.quitter,"width"),height:reference(this.quitter,"height"),top:reference(this.quitter,"top")};
        this.refBas = this.bas && reference(this.bas,"height");
        this.refBoutonsBas = new Map(enfants(this.bas).filter(c=>c.getClassName?.()==="Button").map(c=>[c,{width:reference(c,"width"),height:reference(c,"height")} ]));
        this.refs = new Map();
        this.refsIcones = new Map();
        this.decoupes = new WeakSet();
        this.obs = (texture.onBeginLayoutObservable ?? texture.onBeginRenderObservable)?.add(()=>this.actualiser());
        this.obsFin = this.menu.onAfterDrawObservable?.add(()=>this.actualiser());
        document.fonts?.addEventListener?.("loadingdone",()=>texture.markAsDirty?.());
    }
    appliquer(facteur) { this.facteur = facteur; this.actualiser(); this.texture.markAsDirty?.(); }
    ratio(c,p) { return c?.[`_${p}`]?.ignoreAdaptiveScaling ? 1 : Number(this.texture.idealRatio)||1; }
    fixer(c,p,px) {
        if (!c || !Number.isFinite(px)) return;
        const v = px/this.ratio(c,p);
        const u = c[`_${p}`];
        if (u?.isPixel && Math.abs(u.value-v)<.1) return;
        const s = `${v.toFixed(3)}px`;
        if(c[p]!==s)c[p]=s;
    }
    mesurer(t) {
        const taille = Number(t.fontSizeInPixels)||parseFloat(t.fontSize)||1;
        this.ctx.font = `${t.fontStyle||"normal"} ${t.fontWeight||"400"} ${taille}px ${t.fontFamily||"Arial"}`;
        const tracking=Number(t.metadata?.trackingGrasRatio)||0;
        const mesure=s=>mesurerTexteAvecEspacement(this.ctx,s,tracking,taille);
        const m=this.ctx.measureText(t.text||"");
        const marge=Math.max(4,taille*.1,Number(t.outlineWidth)||0);
        const hauteur=Math.max(taille*1.25,(m.fontBoundingBoxAscent||0)+(m.fontBoundingBoxDescent||0), (m.actualBoundingBoxAscent||0)+(m.actualBoundingBoxDescent||0))+marge*2;
        return {largeur:mesure(t.text||"")+marge*2,hauteur,marge, lignes:w=>decouperTexteEnLigne(t.text,Math.max(1,w-marge*2),mesure)};
    }
    fraction(t,b) {
        let f=1;
        for(let c=t;c&&c!==b;c=c.parent) {
            // Babylon Grid insère des cellules Container : retrouver le Grid et sa cellule.
            const p=c.parent;
            const g=p?.getClassName?.()==="Grid"?p:p?.parent?.getClassName?.()==="Grid"?p.parent:null;
            if(g&&g.columnCount>1) {
                const tag=g.getChildCellInfo?.(c) ?? c.metadata?._cellInfo;
                const col=typeof tag==="string"?Number(tag.split(":")[1]):Number(tag?.column);
                const defs=Array.from({length:g.columnCount},(_,i)=>g.getColumnDefinition(i));
                const total=defs.reduce((a,d)=>a+(Number(d?.value)||0),0);
                if(total>0&&defs.every(d=>!d.isPixel))f*=Number.isInteger(col)&&defs[col]?defs[col].value/total:.7;
                if(p!==g)c=p;
            }
        }
        return Math.max(.15,f);
    }
    installerDecoupe(t) {
        if(this.decoupes.has(t)||typeof t._breakLines!=="function")return;
        this.decoupes.add(t);
        const ancienne=t._breakLines;
        t._breakLines=function(w,h,ctx){
            if(!this.metadata?.retourLigneMainMenu||!(w>0)||!ctx?.measureText)return ancienne.call(this,w,h,ctx);
            const taille=Number(this.fontSizeInPixels)||1;
            const mesurer=s=>mesurerTexteAvecEspacement(ctx,s,Number(this.metadata?.trackingGrasRatio)||0,taille);
            return decouperTexteEnLigne(this.text,Math.max(1,w-4),mesurer).map(text=>({text,width:mesurer(text)}));
        };
    }
    installerScroll() {
        if(this.scroll)return;
        const G=globalThis.BABYLON?.GUI;
        if(!G?.ScrollViewer||this.pile.parent!==this.menu)return;
        const scroll=new G.ScrollViewer("MainMenuScrollAgrandissement");
        scroll.thickness=0; scroll.barSize=12; scroll.barColor="#777777"; scroll.background="transparent";
        scroll.verticalAlignment=G.Control.VERTICAL_ALIGNMENT_TOP;
        scroll.horizontalAlignment=G.Control.HORIZONTAL_ALIGNMENT_CENTER;
        scroll.width="100%";
        scroll.isPointerBlocker=true;
        this.menu.removeControl(this.pile);
        this.menu.addControl(scroll);
        scroll.addControl(this.pile);
        this.pile.top="0px"; this.pile.verticalAlignment=G.Control.VERTICAL_ALIGNMENT_TOP;
        this.pile.width="100%";
        this.pile.metadata={...this.pile.metadata, dispositionMainMenuScroll:true};
        this.scroll=scroll;
    }
    actualiser() {
        if(!this.refLargeur||this.enCours)return;
        const taille=this.texture.getSize?.();
        const W=Number(this.menu.parent?._currentMeasure?.width)||taille?.width;
        const H=Number(this.menu.parent?._currentMeasure?.height)||taille?.height;
        if(!(W>0&&H>0))return;
        this.enCours=true;
        try {
            const f=this.facteur, r=this.ratio(this.menu,"width");
            const boutons=enfants(this.pile).filter(b=>b.getClassName?.()==="Button");
            const groupes=[...boutons,...(this.quitter?[this.quitter]:[])].map(b=>{
                if(!this.refs.has(b))this.refs.set(b,{height:reference(b,"height"),width:reference(b,"width")});
                const ref=this.refs.get(b);
                const ts=textes(b).filter(t=>String(t.text||"").trim().length>1);
                const mesures=ts.map(t=>({t, fraction:this.fraction(t,b), m:this.mesurer(t)}));
                return {b,ref,mesures};
            });
            const requise=Math.max(0,...groupes.flatMap(({b,ref,mesures})=>mesures.map(({m,fraction})=>{
                const part=ref.width.px?1:Math.max(.1,ref.width.valeur);
                return (m.largeur/fraction+16*r)/(part*.9);
            })));
            const onglet=this.texture.getControlByName("FlecheMenuRect");
            const reserveOnglet=onglet?pixels(reference(onglet,"width"),W,this.ratio(onglet,"width")):0;
            const largeur=largeurMenu({base:pixels(this.refLargeur,W,r),facteur:f,requise,disponible:Math.max(1,Math.min(W*.9,W-reserveOnglet))});
            const avant=reference(this.menu,"width");
            const ancien=pixels(avant,W,r);
            const pct=largeur/W*100;
            if(Math.abs(ancien-largeur)>.25) {
                const gauche=parseFloat(this.menu.left)||0;
                if(String(this.menu.left).endsWith("%")&&ancien>0)this.menu.left=`${gauche*largeur/ancien}%`;
                this.menu.width=`${pct.toFixed(5)}%`;
            }
            const largeurUtile=Math.max(1,largeur-28*r);
            for(const {b,ref,mesures} of groupes) {
                const estQuitter=b===this.quitter;
                let bw=ref.width.px?pixels(ref.width,largeur,r)*f:pixels(ref.width,largeur,r);
                if(estQuitter)bw=Math.min(largeurUtile,Math.max(bw,...mesures.map(({m,fraction})=>m.largeur/fraction+12*r)));
                let bh=pixels(ref.height,H,this.ratio(b,"height"))*f;
                if(estQuitter||ref.width.px)this.fixer(b,"width",Math.min(bw,largeurUtile));
                for(const {t,fraction} of mesures) {
                    const m=this.mesurer(t);
                    const w=Math.max(1,Math.min(bw,largeurUtile)*fraction*.9-4*r);
                    const lignes=m.lignes(w);
                    this.installerDecoupe(t);
                    t.metadata ??= {}; t.metadata.retourLigneMainMenu=lignes.length>1;
                    t.textWrapping=lignes.length>1?BABYLON.GUI.TextWrapping.WordWrap:BABYLON.GUI.TextWrapping.Clip;
                    t.resizeToFit=false;
                    bh=Math.max(bh,m.hauteur*Math.max(1,lignes.length)+8*r);
                }
                this.fixer(b,"height",bh);
                for(const c of enfants(b).flatMap(e=>enfants(e)).filter(c=>c.getClassName?.()==="Ellipse")) {
                    if(!this.refsIcones.has(c))this.refsIcones.set(c,{width:reference(c,"width"),height:reference(c,"height")});
                    const refI=this.refsIcones.get(c);
                    if(refI.width.px)this.fixer(c,"width",Math.min(bw*.25,pixels(refI.width,bw,r)*f));
                    if(refI.height.px)this.fixer(c,"height",Math.min(bh,pixels(refI.height,bh,r)*f));
                }
            }
            const haut=Math.max(pixels(this.refPile.top,H,r),this.quitter?(pixels(this.refQuitter.top,H,r)+pixels(reference(this.quitter,"height"),H,this.ratio(this.quitter,"height"))+12*r):0);
            const bas=this.bas?Math.min(H*.3,pixels(this.refBas,H,r)*f):0;
            if(this.bas) {
                this.fixer(this.bas,"height",bas);
                for(const [b,ref] of this.refBoutonsBas) {
                    if(ref.width.px)this.fixer(b,"width",Math.min(largeurUtile,bas,pixels(ref.width,largeur,r)*f));
                    if(ref.height.px)this.fixer(b,"height",Math.min(bas,pixels(ref.height,bas,r)*f));
                }
            }
            const vue=Math.max(1, H-haut-bas-8*r);
            const spacing=this.refPile.spacing*f;
            if(Math.abs(Number(this.pile.spacing)-spacing)>.01)this.pile.spacing=spacing;
            const visibles=enfants(this.pile).filter(c=>c.isVisible!==false);
            const contenu=visibles.reduce((s,c)=>s+(pixels(reference(c,"height"),H,this.ratio(c,"height"))||Number(c.heightInPixels)||0),0)+Math.max(0,visibles.length-1)*spacing*r;
            if(contenu>vue+1)this.installerScroll();
            if(this.scroll) {
                this.fixer(this.scroll,"top",haut); this.fixer(this.scroll,"height",vue);
                this.fixer(this.pile,"height",Math.max(vue,contenu));
            } else { this.fixer(this.pile,"top",haut); this.fixer(this.pile,"height",vue); }
            this.diagnostic={facteur:f,largeur,requise,vue,contenu,scroll:!!this.scroll};
        } finally { this.enCours=false; }
    }
}
