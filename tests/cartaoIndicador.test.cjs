const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const dashboard = require('../src/utils/dashboard.ts');

function carregarComponente(arquivo, modulos = {}) {
    const filename = resolve(__dirname, '../src/components/dashboard', arquivo);
    const codigo = ts.transpileModule(readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
        fileName: filename,
    }).outputText;
    // Substitui somente as dependências nativas; executa os componentes e a lógica reais.
    const jsx = (type, props) => typeof type === 'function' ? type(props) : { type, props };
    const dependencias = {
        'react/jsx-runtime': { jsx, jsxs: jsx },
        'react-native': { View: 'View', StyleSheet: { create: (styles) => styles } },
        '../ui/Texto': { Text: 'Text' },
        '@expo/vector-icons': { Feather: 'Feather' },
        '../../theme/colors': {
            colors: { statusFundo: { aberta: 'verde', fechada: 'neutro', cancelada: 'vermelho' } },
        },
        '../../utils/dashboard': dashboard,
        ...modulos,
    };
    const exports = {};
    runInNewContext(codigo, {
        exports,
        require: (nome) => {
            assert.ok(Object.hasOwn(dependencias, nome), nome);
            return dependencias[nome];
        },
    }, { filename });
    return exports;
}

const selo = carregarComponente('SeloVariacao.tsx');
const { CartaoIndicador } = carregarComponente('CartaoIndicador.tsx', { './SeloVariacao': selo });

function comparacaoDoCartao(atual, anterior, falha = false) {
    const cartao = CartaoIndicador({
        rotulo: 'Vendas',
        valor: String(atual),
        comparacao: dashboard.obterComparacaoIndicador(atual, anterior, falha),
    });
    return cartao.props.children[2].props.children;
}

test('Vendas mostra 0% quando os dois períodos têm seis vendas', () => {
    const comparacao = comparacaoDoCartao(6, 6);
    const [icone, percentual] = comparacao.props.children;
    assert.equal(icone.props.name, 'minus');
    assert.equal(percentual.props.children, '0%');
    assert.equal(comparacao.props.accessibilityLabel, 'Estável: 0%');
});

test('Vendas mantém a seta e a porcentagem no aumento ou na queda', () => {
    const [iconeAlta, percentualAlta] = comparacaoDoCartao(6, 5).props.children;
    assert.equal(iconeAlta.props.name, 'arrow-up');
    assert.equal(percentualAlta.props.children, '20%');

    const [iconeQueda, percentualQueda] = comparacaoDoCartao(6, 8).props.children;
    assert.equal(iconeQueda.props.name, 'arrow-down');
    assert.equal(percentualQueda.props.children, '25%');
});

test('Vendas não mostra 0% sem base anterior ou quando a consulta falha', () => {
    const semBase = comparacaoDoCartao(6, 0);
    assert.equal(semBase.props.accessibilityLabel, 'Sem base para comparação');
    assert.equal(semBase.props.children.props.name, 'minus');
    assert.equal(comparacaoDoCartao(6, undefined, true), null);
});
