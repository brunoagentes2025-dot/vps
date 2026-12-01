<?php
/*
 * Guarda cada pedido do formulário em leads.txt (na mesma pasta deste arquivo).
 * Os mais novos ficam no topo, cada um com a data e hora do envio.
 * É um backup, pra caso a pessoa não consiga mandar a mensagem no WhatsApp.
 */
$ARQUIVO = 'leads.txt'; // dá pra trocar o nome (ex.: 'leads-x7k2.txt')

header('Content-Type: text/plain; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit; }

$raw = file_get_contents('php://input', false, null, 0, 20000);
$d = json_decode((string)$raw, true);
if (!is_array($d)) { http_response_code(400); exit; }

function campo($d, $k, $max) {
    $v = isset($d[$k]) && is_string($d[$k]) ? $d[$k] : '';
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v); // tira quebras de linha e caracteres de controle
    $v = trim(preg_replace('/\s+/u', ' ', $v));
    preg_match('/^.{0,' . (int)$max . '}/us', $v, $m); // corta sem quebrar acentos, sem depender de mbstring
    return isset($m[0]) ? $m[0] : '';
}

$nome      = campo($d, 'nome', 120);
$negocio   = campo($d, 'negocio', 160);
$faz       = campo($d, 'faz', 800);
$instagram = campo($d, 'instagram', 80);
$whatsapp  = campo($d, 'whatsapp', 40);

if ($nome === '' || $negocio === '' || $faz === '' || strlen(preg_replace('/\D/', '', $whatsapp)) < 10) {
    http_response_code(422); exit;
}

// mesma mensagem que vai pro WhatsApp
$linhas = [
    'Meu nome'            => $nome,
    'Negócio'             => $negocio,
    'O que faço ou vendo' => $faz,
    'Instagram'           => $instagram,
    'Meu WhatsApp'        => $whatsapp,
];
$msg = "Olá! Quero ver a prévia da minha página.\n";
foreach ($linhas as $rotulo => $valor) {
    if ($valor !== '') $msg .= "\n*{$rotulo}:* {$valor}";
}

$data = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('d/m/Y H:i:s');
$entrada = "==================================================\n"
         . "ENVIADO EM: {$data}\n"
         . "==================================================\n"
         . $msg . "\n\n\n";

// grava no topo do arquivo (mais novo primeiro), com trava pra dois envios simultâneos não se misturarem
$caminho = __DIR__ . '/' . $ARQUIVO;
$fp = @fopen($caminho, 'c+');
if (!$fp) { http_response_code(500); exit; }
if (flock($fp, LOCK_EX)) {
    $antigo = stream_get_contents($fp);
    rewind($fp);
    fwrite($fp, $entrada . $antigo);
    fflush($fp);
    flock($fp, LOCK_UN);
}
fclose($fp);

echo 'ok';
