/* ==========================================================================
   Textos legais — Termos de Serviço e Política de Privacidade (LGPD)
   MINUTA: revisar com advogado antes do lançamento. Campos entre
   colchetes precisam ser preenchidos com os dados reais da empresa.
   ========================================================================== */

const COMPANY_LEGAL = {
  name: '[Razão social da BioFlux]',
  cnpj: '[CNPJ da BioFlux]',
  address: '[Endereço completo]',
  dpoEmail: 'privacidade@bioflux.app',
  supportEmail: 'suporte@bioflux.app',
  forum: '[Comarca da sede]',
};

const TERMS = {
  title: 'Termos de Serviço',
  version: TERMS_VERSION,
  date: TERMS_DATE,
  sections: [
    ['objeto', 'Objeto', `
      <p>Estes Termos regulam o uso do BioFlux, software como serviço (SaaS) para controle de estoque de reagentes, testes rápidos e insumos laboratoriais, fornecido por ${COMPANY_LEGAL.name}, inscrita no CNPJ ${COMPANY_LEGAL.cnpj} (“BioFlux”), à pessoa jurídica que contrata o serviço (“Cliente”).</p>
      <p>Ao criar uma conta, o representante declara ter poderes para aceitar estes Termos em nome do Cliente.</p>`],
    ['conta', 'Conta e acesso', `
      <ul>
        <li>O cadastro exige dados verdadeiros e atualizados da empresa e do responsável.</li>
        <li>O acesso é liberado pela equipe BioFlux após a validação do cadastro e a confirmação do pagamento do plano escolhido.</li>
        <li>O Cliente define os usuários da sua equipe e os níveis de acesso (Gestor, Técnico, Leitor) e responde pelos atos praticados com essas credenciais.</li>
        <li>Senhas são pessoais e intransferíveis. Suspeitas de uso indevido devem ser comunicadas imediatamente a ${COMPANY_LEGAL.supportEmail}.</li>
      </ul>`],
    ['plano', 'Planos, pagamento e bloqueio', `
      <ul>
        <li>O serviço é cobrado mensalmente conforme o plano contratado. Valores e limites constam na área “Eu › Plano”.</li>
        <li>A equipe BioFlux não tem acesso aos dados completos do cartão do Cliente; o processamento é feito por intermediador de pagamento.</li>
        <li>Faturas em aberto por mais de 30 dias podem levar ao bloqueio do acesso, com aviso prévio. Os dados permanecem preservados durante o bloqueio e o acesso é restabelecido após a quitação.</li>
      </ul>`],
    ['uso', 'Uso adequado', `
      <p>O Cliente se compromete a não usar o BioFlux para fins ilícitos, a não tentar acessar dados de outros clientes e a não inserir dados pessoais sensíveis de pacientes, pois o sistema se destina ao controle de materiais e não a prontuários ou laudos.</p>`],
    ['responsabilidade', 'Responsabilidades', `
      <p>O BioFlux é uma ferramenta de apoio à gestão. A conferência física do estoque, a conformidade sanitária (incluindo a RDC 786/2023) e as decisões técnicas do laboratório são responsabilidade do Cliente e de seu responsável técnico.</p>
      <p>A BioFlux empenha esforços razoáveis para manter o serviço disponível e os dados íntegros, com backups periódicos, mas não responde por lucros cessantes ou danos indiretos.</p>`],
    ['dados', 'Dados e propriedade', `
      <p>Os dados de estoque inseridos pertencem ao Cliente, que pode exportá-los a qualquer momento (backup JSON e planilhas CSV). O tratamento de dados pessoais segue a <a href="#/privacidade">Política de Privacidade</a>.</p>`],
    ['encerramento', 'Cancelamento', `
      <p>O Cliente pode cancelar a assinatura a qualquer tempo. Após o cancelamento, os dados ficam disponíveis para exportação por 30 dias e depois são excluídos, salvo obrigação legal de guarda.</p>`],
    ['alteracoes', 'Alterações e foro', `
      <p>Mudanças relevantes nestes Termos serão comunicadas com 30 dias de antecedência e exigirão novo aceite. Fica eleito o foro da ${COMPANY_LEGAL.forum}, com aplicação da lei brasileira.</p>`],
  ],
};

const PRIVACY = {
  title: 'Política de Privacidade',
  version: TERMS_VERSION,
  date: TERMS_DATE,
  sections: [
    ['quem', 'Quem somos', `
      <p>${COMPANY_LEGAL.name}, CNPJ ${COMPANY_LEGAL.cnpj}, ${COMPANY_LEGAL.address}. Esta Política explica como tratamos dados pessoais conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).</p>
      <p>Para os dados da conta (responsável e usuários), a BioFlux atua como <b>controladora</b>. Para os dados que o Cliente insere no sistema sobre sua própria operação, a BioFlux atua como <b>operadora</b>, seguindo as instruções do Cliente.</p>`],
    ['dados', 'Dados que coletamos', `
      <table class="t"><thead><tr><th>Dado</th><th>Finalidade</th><th>Base legal (art. 7º)</th></tr></thead><tbody>
        <tr><td>Nome, e-mail, telefone e cargo do responsável e dos usuários</td><td>Criar e administrar a conta, autenticar o acesso, prestar suporte</td><td>Execução de contrato (V)</td></tr>
        <tr><td>CNPJ, razão social e endereço da empresa</td><td>Faturamento e obrigações fiscais</td><td>Obrigação legal (II)</td></tr>
        <tr><td>Registros de acesso e de ações no sistema (auditoria)</td><td>Segurança, rastreabilidade e prevenção a fraudes</td><td>Legítimo interesse (IX) e Marco Civil da Internet</td></tr>
        <tr><td>E-mail para novidades e conteúdos</td><td>Comunicação de marketing</td><td>Consentimento (I) — opcional e revogável</td></tr>
      </tbody></table>
      <p>Não coletamos dados pessoais sensíveis e pedimos que o Cliente não insira dados de pacientes no sistema.</p>`],
    ['compartilhamento', 'Compartilhamento', `
      <p>Compartilhamos dados apenas com fornecedores necessários à prestação do serviço — hospedagem em nuvem, envio de e-mails e intermediador de pagamento —, todos sujeitos a obrigações contratuais de confidencialidade e segurança. Não vendemos dados pessoais.</p>
      <p>Alguns fornecedores podem armazenar dados fora do Brasil; nesses casos, adotamos as salvaguardas previstas no art. 33 da LGPD.</p>`],
    ['seguranca', 'Segurança da informação', `
      <ul>
        <li>Tráfego criptografado (HTTPS/TLS) e senhas armazenadas apenas como hash.</li>
        <li>Controle de acesso por níveis de permissão e registro de auditoria das ações administrativas.</li>
        <li>A equipe BioFlux não tem acesso aos dados de cartão do Cliente.</li>
        <li>Backups periódicos e isolamento dos dados entre empresas clientes.</li>
        <li>Em caso de incidente de segurança com risco relevante, comunicaremos o Cliente e a ANPD conforme o art. 48 da LGPD.</li>
      </ul>`],
    ['retencao', 'Por quanto tempo guardamos', `
      <p>Mantemos os dados enquanto a conta estiver ativa. Após o cancelamento, os dados são excluídos em até 30 dias, exceto registros que a lei obriga a guardar (por exemplo, registros de acesso por 6 meses e documentos fiscais por 5 anos).</p>`],
    ['direitos', 'Seus direitos', `
      <p>Conforme o art. 18 da LGPD, você pode solicitar: confirmação e acesso aos dados; correção; anonimização, bloqueio ou eliminação de dados desnecessários; portabilidade; informação sobre compartilhamentos; e revogação do consentimento.</p>
      <p>Os pedidos podem ser feitos em “Eu › Meu acesso › Privacidade e dados” ou pelo e-mail do encarregado. Respondemos em até 15 dias.</p>`],
    ['encarregado', 'Encarregado (DPO)', `
      <p>Contato do encarregado pelo tratamento de dados pessoais: <a href="mailto:${COMPANY_LEGAL.dpoEmail}">${COMPANY_LEGAL.dpoEmail}</a>. Você também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).</p>`],
  ],
};
