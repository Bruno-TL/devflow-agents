// Mapa de execução do DevFlow no Herdr. Só mostra: o clique leva à sessão, nada é aberto, fechado ou respondido aqui.
import { View, div, svg, image, PathBuilder } from 'gpui-kit'
import { theme, terminals, agents, panes, focused, spaces, readTextFile, run, props, settings, checking, window as janela } from 'herdr'
import { ALTURA, ALTURA_SUB, LADO, SUB, dispor, escolherExec, montar, montarSessoes } from './modelo.js'

const VALIDADE = 10_000
const limitar = (v,min,max) => Math.max(min,Math.min(max,v))
const zoomApp = () => Number(settings().zoom) || 1
const cores = t => ({pronto:t.done,trabalhando:t.working,permissao:t.blocked,erro:t.ansi1,parada:t.muted,futuro:t.dim})
const FALA = {pronto:'pronto',trabalhando:'trabalhando',permissao:'esperando uma permissão',erro:'erro',parada:'parada',futuro:'ainda não abriu'}

// Só para o herdr-app check, que não tem janela nem sessões: desenha um mapa completo e acusa o que quebrar.
const sub = e => JSON.stringify({t:'Explore',e,i:0,d:'exemplo'})
const EXEMPLO = [{versao:1,etapa:5,orquestrador:'t1',sessoes:['planner','builder','reviewer'].map((papel,i)=>({n:i+1,papel,nome:papel,endereco:papel,cliente:'claude',subagentes:2}))},
  [{address:'t1',status:'working'},{address:'builder',name:'builder',status:'idle'},{address:'reviewer',name:'reviewer',status:'working',labels:{'devflow.sub.a':sub('working'),'devflow.sub.b':sub('done')}}]]

// Ajudante aberto sem painel não aceita foco: espia por cima, como faz a lista de agentes do Herdr.
const irPara = terminal => panes().some(p=>p.terminal === terminal) ? run('pane.focus',{terminal}) : run('terminal.peek',{terminal})

export default class Mapa extends View {
  init(_props,cx) {
    this.estado = null
    this.bomEm = 0
    if (checking()) { this.area = {w:900,h:420}; this.lista = 'reviewer'; return }
    cx.timer.every(2000,cx=>this.atualizar(cx))
  }

  foco() {
    const f = focused()
    return {terminal:f?.terminal,espaco:f?.space ?? spaces().find(s=>s.active)?.id,aba:f?.tab,fixa:props()?.exec}
  }

  grafo() {
    if (checking()) return {exec:undefined,...montar(...EXEMPLO,1000)}
    const desde = new Map(agents().map(a=>[a.address,a.since])), agora = Date.now()
    const lista = terminals().map(t=>({...t,desde:desde.get(t.address) ?? null})), foco = this.foco()
    const exec = escolherExec(lista,foco)
    return {exec,...(exec && exec === this.exec && montar(this.estado,lista,agora,exec)) || montarSessoes(lista,foco.espaco,agora)}
  }

  atualizar(cx) {
    if (this.lendo || janela()?.visible === false) return
    this.lendo = true
    const {exec} = this
    cx.spawn(async cx=>{
      let estado
      try { estado = exec && JSON.parse(await readTextFile(exec+'/estado.json')) } catch {}
      this.lendo = false
      if (exec !== this.exec) return this.atualizar(cx)
      if (estado) { this.estado = estado; this.bomEm = Date.now() }
      // Pega o arquivo no meio de uma gravação: mantém o último bom por um tempo.
      else if (Date.now()-this.bomEm > VALIDADE) this.estado = null
      if (JSON.stringify(this.grafo()) !== this.visto) cx.notify()
    })
  }

  render(cx) {
    const t = theme(), g = this.grafo()
    this.visto = JSON.stringify(g)
    if (g.exec !== this.exec) {
      this.exec = g.exec
      this.estado = this.vista = this.lista = null
      this.atualizar(cx)
    }
    const raiz = div().id('devflow-mapa').size_full().relative().overflow_hidden().bg(t.canvas).text_color(t.foreground)
      .on_size_change(({width,height},cx)=>{ this.area = {w:width/zoomApp(),h:height/zoomApp()}; cx.notify() })
    if (!this.area) return raiz

    const {w,h} = this.area, d = dispor(g,{largura:w,altura:h})
    const v = this.vista ?? {z:d.escala,x:Math.max(8,(w-d.tamanho.w*d.escala)/2),y:Math.max(2,(h-d.tamanho.h*d.escala)/2)}
    const {z} = v, cor = cores(t), px = x => v.x+x*z, py = y => v.y+y*z
    const camada = (caminho,c) => window.paint_path(caminho.build(),c).absolute().inset_0()
    const traco = (largura=1.5) => PathBuilder.stroke(largura*Math.max(1,z))

    // Um tracejado por fileira: ponto a ponto, o Herdr interrompe o desenho por demora.
    const passo = 16*Math.max(z,0.8), pontos = PathBuilder.stroke(1.5).dash_array([1.5,passo-1.5])
    for (let y = v.y%passo; y < h; y += passo) pontos.move_to(v.x%passo-passo,y).line_to(w,y)

    const portas = new Map()
    const porta = (id,lado) => {
      const p = d.pos[id], x = px(p.x+(lado === 'd' ? LADO : 0)), y = py(p.y+LADO/2)
      portas.set(id+lado,[x,y])
      return [x,y]
    }
    const curva = ([x1,y1],[x2,y2],c) => { const m = (x1+x2)/2; return c.move_to(x1,y1).cubic_bezier_to(x2,y2,m,y1,m,y2) }
    const ligacao = ([de,para,tipo]) => {
      if (tipo !== 'volta') return camada(curva(porta(de,'d'),porta(para,'e'),traco()),t.dim)
      // Sai pela direita, contorna por baixo do nome e chega ao lado direito do destino.
      const [x1,y1] = porta(de,'d'), [x2,y2] = porta(para,'d'), r = 8*z, x = x1+32*z
      return camada(traco().move_to(x1,y1).line_to(x-r,y1).curve_to(x,y1+r,x,y1).line_to(x,y2-r).curve_to(x-r,y2,x,y2).line_to(x2,y2),t.dim)
    }
    const ligacaoSub = (no,s) => {
      const a = d.pos[no.id], b = d.pos['sub:'+s.id], c = traco(1.2).dash_array([4,3])
      if (b.x > a.x+LADO) return camada(curva(porta(no.id,'d'),[px(b.x),py(b.y+SUB/2)],c),cor[s.situacao])
      const [y1,y2] = b.y < a.y ? [a.y,b.y+ALTURA_SUB] : [a.y+ALTURA,b.y], m = (y1+y2)/2, x1 = a.x+LADO/2, x2 = b.x+SUB/2
      return camada(c.move_to(px(x1),py(y1)).cubic_bezier_to(px(x2),py(y2),px(x1),py(m),px(x2),py(m)),cor[s.situacao])
    }

    const texto = (conteudo,tamanho,c) => div().w_full().text_center().truncate().text_size(tamanho*z).line_height(tamanho*1.35*z).text_color(c).child(conteudo)
    const legenda = (x,y,largura,nome,detalhe,apagado) => div().absolute().left(px(x-largura/2)).top(py(y)).w(largura*z).flex().flex_col()
      .child(texto(nome,11,apagado ? t.muted : t.foreground))
      .child(texto(detalhe,9.5,t.muted).font_family(settings().font_family))
    const programas = new Map(terminals().map(x=>[x.address,x.program]))
    const icone = (no,tamanho) => {
      const p = no.icone?.startsWith('mods/') || programas.get(no.terminal)?.tint
      return !no.icone ? div() : (p ? svg(no.icone).text_color(t.foreground) : image(no.icone)).size(tamanho).opacity(no.situacao === 'futuro' ? 0.45 : 1)
    }
    const desenharNo = no => {
      const p = d.pos[no.id], quadro = div().id('no-'+no.id).absolute().left(px(p.x)).top(py(p.y)).size(LADO*z).rounded(8*z).border(1.5).border_color(cor[no.situacao])
        .bg(t.surface).flex().items_center().justify_center().child(icone(no,18*z)).tooltip(`${no.nome}: ${FALA[no.situacao]}`).accessibility_label(`${no.nome}: ${FALA[no.situacao]}`)
      return quadro.when(no.id === 'tarefa',e=>e.rounded_l(LADO*z/2)).when(no.situacao === 'futuro',e=>e.border_dashed())
        .when(!!no.terminal,e=>e.cursor_pointer().hover(s=>s.bg(t.hover)).on_click(()=>{ if (!this.arrastou) irPara(no.terminal) }))
    }
    const desenharSub = s => {
      const p = d.pos['sub:'+s.id]
      return div().id('sub-'+s.id).absolute().left(px(p.x)).top(py(p.y)).size(SUB*z).rounded(SUB*z/2).border(1.5).border_color(cor[s.situacao]).bg(t.surface)
        .flex().items_center().justify_center().child(div().size(7*z).rounded(4*z).bg(cor[s.situacao])).tooltip(s.detalhe || s.nome)
    }
    const total = no => (d.compacto ? no.subs.length : 0)+(Array.isArray(no.encerrados) ? no.encerrados.length : no.encerrados)
    const contador = no => {
      const p = d.pos[no.id], lado = 15*Math.max(z,0.8), c = d.compacto && no.subs.length ? cor.trabalhando : t.muted
      return div().id('conta-'+no.id).absolute().left(px(p.x+LADO)-lado*0.6).top(py(p.y)-lado*0.4).h(lado).min_w(lado).px(3).rounded(lado/2).border(1).border_color(c).bg(t.raised)
        .flex().items_center().justify_center().text_size(9*Math.max(z,0.8)).text_color(t.foreground).cursor_pointer().tooltip('Subagentes desta sessão')
        .child(String(total(no))).on_click((_e,cx)=>{ if (!this.arrastou) { this.lista = no.id; cx.notify() } })
    }
    const lista = no => div().id('lista').absolute().top(26).right(8).w(240).max_h(Math.max(60,h-34)).overflow_y_scroll().on_scroll_wheel((_e,cx)=>cx.stop_propagation()).p(8).flex().flex_col().gap(4)
      .bg(t.popover).border(1).border_color(t.border).rounded(8).text_size(11).on_mouse_down_out((_e,cx)=>{ this.lista = null; cx.notify() })
      .child(div().text_color(t.muted).child('Subagentes de '+no.nome))
      .children([...no.subs,...Array.isArray(no.encerrados) ? no.encerrados : []].map(s=>div().flex().items_center().gap(6)
        .child(div().flex_none().size(7).rounded(4).bg(cor[s.situacao])).child(div().flex_none().child(s.nome)).child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(s.detalhe))))
      .when(!Array.isArray(no.encerrados),e=>e.child(`${no.encerrados} usados; a sessão já foi encerrada.`))
    const botao = (id,rotulo,acao) => div().id(id).px(6).py(2).rounded(5).bg(t.raised).text_color(t.muted).cursor_pointer().hover(s=>s.bg(t.hover)).child(rotulo).on_click(acao)

    const ligas = g.ligas.map(ligacao), subs = d.compacto ? [] : g.nos.flatMap(no=>no.subs.map(s=>[no,s])), ligasSub = subs.map(([no,s])=>ligacaoSub(no,s))
    const aberto = g.nos.find(no=>no.id === this.lista)
    return raiz
      .on_scroll_wheel((e,cx)=>{
        const novo = limitar(z*Math.exp(limitar(e.delta.y,-120,120)*0.0025),0.5,2), p = e.local_position ?? {x:0,y:0}, x = p.x/zoomApp(), y = p.y/zoomApp()
        this.vista = {z:novo,x:x-(x-v.x)*novo/z,y:y-(y-v.y)*novo/z}
        cx.notify()
      })
      .on_mouse_down('left',e=>{ this.arrastou = false; this.pega = {x:e.position.x,y:e.position.y,v} })
      .on_window_mouse_move((e,cx)=>{
        if (!this.pega) return
        if (e.pressed_button !== 'left') { this.pega = null; return }
        const dx = e.position.x-this.pega.x, dy = e.position.y-this.pega.y
        if (!this.arrastou && Math.hypot(dx,dy) < 4) return
        this.arrastou = true
        this.vista = {...this.pega.v,x:this.pega.v.x+dx/zoomApp(),y:this.pega.v.y+dy/zoomApp()}
        cx.notify()
      })
      .on_window_mouse_up('left',()=>{ this.pega = null })
      .child(camada(pontos,t.border))
      .children(ligas).children(ligasSub)
      .children([...portas.values()].map(([x,y])=>div().absolute().left(x-3*z).top(y-3*z).size(6*z).rounded(3*z).bg(t.dim)))
      .children(g.nos.map(desenharNo)).children(subs.map(([,s])=>desenharSub(s)))
      .children(g.nos.map(no=>legenda(d.pos[no.id].x+LADO/2,d.pos[no.id].y+LADO+3,84,no.nome,no.detalhe,no.situacao === 'futuro')))
      .children(subs.map(([,s])=>legenda(d.pos['sub:'+s.id].x+SUB/2,d.pos['sub:'+s.id].y+SUB+2,76,s.nome,s.detalhe,false)))
      .children(g.nos.filter(no=>total(no) > 0).map(contador))
      .child(div().absolute().top(6).left(10).text_size(11).text_color(t.muted).child(g.titulo))
      .child(div().absolute().top(4).right(8).flex().gap(4).text_size(10).child(botao('ajustar','Ajustar',(_e,cx)=>{ this.vista = null; cx.notify() }))
        .when(!props()?.aba,e=>e.child(botao('aba','Abrir em aba',()=>run('tab.new',{name:'Mapa',mod:'devflow-mapa',props:{aba:true,exec:this.exec}})))))
      .when(!!aberto,e=>e.child(lista(aberto)))
  }
}
