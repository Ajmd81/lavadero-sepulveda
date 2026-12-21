-- ============================================================================
-- Deja un solo tamaño para los 23 modelos que tenían dos (PostgreSQL)
--
-- ORDEN: 1) desplegar la versión con DataInitializer.java corregido
--        2) ejecutar este script
-- Si se ejecuta antes, el servidor antiguo vuelve a añadir los repetidos
-- la próxima vez que arranque.
--
-- MODO PRUEBA: termina en ROLLBACK, así que no cambia nada; solo enseña lo que
-- borraría. Para aplicarlo de verdad, cambia el ROLLBACK final por COMMIT.
--
-- Uso:  psql "<conexión>" -v ON_ERROR_STOP=1 -f sql/unificar_tamano_modelos.sql
-- ============================================================================
SET client_encoding = 'UTF8';

BEGIN;

-- Tamaño que se queda cada modelo. "clave" es el nombre sin espacios ni guiones,
-- para cubrir también variantes como "crv", "c5-aircross" o "clase-b".
CREATE TEMP TABLE tamano_elegido (marca text, clave text, categoria text) ON COMMIT DROP;
INSERT INTO tamano_elegido VALUES
    ('BMW',        'x3',            'todoterreno'),
    ('Citroën',    'c5aircross',    'monovolumen'),
    ('Honda',      'crv',           'monovolumen'),
    ('Honda',      'hrv',           'monovolumen'),
    ('Honda',      'pilot',         'todoterreno'),
    ('Hyundai',    'santafe',       'todoterreno'),
    ('Kia',        'sorento',       'todoterreno'),
    ('Mazda',      'cx5',           'monovolumen'),
    ('Mazda',      'cx7',           'todoterreno'),
    ('Nissan',     'xtrail',        'todoterreno'),
    ('Opel',       'grandland',     'monovolumen'),
    ('Peugeot',    '5008',          'todoterreno'),
    ('Renault',    'koleos',        'todoterreno'),
    ('Seat',       'tarraco',       'todoterreno'),
    ('Skoda',      'karoq',         'monovolumen'),
    ('Skoda',      'kodiaq',        'todoterreno'),
    ('Toyota',     'rav4',          'monovolumen'),
    ('Xpeng',      'g9',            'todoterreno'),
    ('BYD',        'atto3',         'monovolumen'),
    ('Fiat',       'doblo',         'furgoneta_pequena'),
    ('Mercedes',   'claseb',        'monovolumen'),
    ('Mercedes',   'viano',         'furgoneta_grande'),
    ('Volkswagen', 'golfsportsvan', 'monovolumen');

-- Filas de esos modelos, marcando cuáles se borran
CREATE TEMP TABLE filas_modelos ON COMMIT DROP AS
SELECT vm.id, vm.brand, vm.name, vc.name AS categoria_actual,
       t.clave, t.categoria AS categoria_elegida,
       vc.name <> t.categoria AS borrar
FROM vehicle_models vm
JOIN vehicle_categories vc ON vc.id = vm.category_id
JOIN tamano_elegido t
  ON lower(vm.brand) = lower(t.marca)
 AND regexp_replace(lower(vm.name), '[^a-z0-9]', '', 'g') = t.clave;

-- Seguridad: si algún modelo no tiene ya una fila con el tamaño elegido, se para
-- todo, porque al borrar las demás desaparecería del catálogo.
DO $$
DECLARE faltan text;
BEGIN
    SELECT string_agg(t.marca || ' ' || t.clave, ', ') INTO faltan
    FROM tamano_elegido t
    WHERE NOT EXISTS (SELECT 1 FROM filas_modelos f
                      WHERE lower(f.brand) = lower(t.marca)
                        AND f.clave = t.clave AND NOT f.borrar);
    IF faltan IS NOT NULL THEN
        RAISE EXCEPTION 'Sin fila con el tamaño elegido: %. No se ha borrado nada.', faltan;
    END IF;
END $$;

-- Filas que se van a borrar (el 21/12/2026 eran 28). Guarda esta salida:
-- con ella se puede rehacer cualquier fila.
SELECT id, brand AS marca, name AS modelo,
       categoria_actual AS se_borra, categoria_elegida AS se_queda
FROM filas_modelos WHERE borrar ORDER BY brand, name, id;

DELETE FROM vehicle_models WHERE id IN (SELECT id FROM filas_modelos WHERE borrar);

-- Resultado: lo que queda de los 23 modelos
SELECT vm.id, vm.brand AS marca, vm.name AS modelo, vc.name AS tamano
FROM vehicle_models vm
JOIN vehicle_categories vc ON vc.id = vm.category_id
WHERE vm.id IN (SELECT id FROM filas_modelos)
ORDER BY vm.brand, vm.name;

ROLLBACK;  -- cámbialo por COMMIT para aplicarlo
