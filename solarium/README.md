## Подключение

В корне основного репозитория (Solarium-Voidcrew) поочереди выполнить команды:

```sh
git submodule update --init Astramilitarum
git submodule update --init Horusheresy
```

Сборка с подключённым модулем или выбрать в отладке один из вариантов заготовленных:

```sh
tools/build/build.sh dm -DASTRAMILITARUM -DHORUSHERESY
```

Без флагов билд скомпилируется без модулей как обычно

## Векторная овермапа

Векторная овермапа включается флагом `-DASTRAMILITARUM`. Astramilitarum содержит серверную физику, команды гельма, ограничитель автопилота и клиентский код SVG-гельма. Сборка без флага `ASTRAMILITARUM` использует управление по клеткам.

Флаг `-DHORUSHERESY` необязателен для овермапы. При сборке Astramilitarum всё ещё использует отдельные спрайты и звуки из каталога Horusheresy для других функций.

Чтобы проверить векторную проекцию вместе с тестами основного интерфейса, из каталога `tgui` выполни:

```sh
bun test packages ../Astramilitarum/tgui/vector_helm/vectorHelm.test.ts
```

<!-- VOIDCREW EDIT: SOLARIUM - ERP integration documentation. -->
Подключение ERP и конструктор персонажа описаны в [ERP.md](ERP.md).
