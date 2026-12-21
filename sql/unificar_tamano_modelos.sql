-- ============================================================================
-- Deja un solo tamaño para los 23 modelos que tenían dos (MySQL 8 o posterior)
--
-- ORDEN: 1) desplegar la versión con DataInitializer.java corregido
--        2) hacer una copia de seguridad
--        3) ejecutar este script
--
-- MODO PRUEBA: termina en ROLLBACK, así que no cambia nada; solo enseña lo que
-- borraría. Para aplicarlo de verdad, cambia el ROLLBACK final por COMMIT.
--
-- Uso:  mysql <conexión> --table --default-character-set=utf8mb4 < sql/unificar_tamano_modelos.sql
-- ============================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- Tamaño que se queda cada modelo. "clave" es el nombre sin espacios ni guiones,
-- para cubrir también variantes como "crv", "c5-aircross" o "clase-b".
-- (Las tablas temporales solo existen en esta conexión.)
CREATE TEMPORARY TABLE tamano_elegido (
    marca varchar(50), clave varchar(50), categoria varchar(50)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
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

START TRANSACTION;

-- Filas de esos modelos, marcando cuáles se borran
CREATE TEMPORARY TABLE filas_modelos AS
SELECT vm.id, vm.brand, vm.name, vc.name AS categoria_actual,
       t.marca, t.clave, t.categoria AS categoria_elegida,
       CONVERT(vc.name USING utf8mb4) COLLATE utf8mb4_0900_ai_ci <> t.categoria AS borrar
FROM vehicle_models vm
JOIN vehicle_categories vc ON vc.id = vm.category_id
JOIN tamano_elegido t
  ON CONVERT(vm.brand USING utf8mb4) COLLATE utf8mb4_0900_ai_ci = t.marca
 AND REGEXP_REPLACE(LOWER(CONVERT(vm.name USING utf8mb4)), '[^a-z0-9]', '') COLLATE utf8mb4_0900_ai_ci = t.clave;

-- Seguridad: si algún modelo no tiene ya una fila con el tamaño elegido, no se
-- borra nada, porque desaparecería del catálogo. Tampoco si la tabla no es
-- InnoDB, porque entonces el ROLLBACK no podría deshacer el borrado.
SELECT COUNT(*), GROUP_CONCAT(t.marca, ' ', t.clave SEPARATOR ', ') INTO @faltan, @cuales
FROM tamano_elegido t
LEFT JOIN filas_modelos f ON f.marca = t.marca AND f.clave = t.clave AND f.borrar = 0
WHERE f.id IS NULL;

SELECT COUNT(*) INTO @innodb FROM information_schema.tables
WHERE table_schema = DATABASE() AND table_name = 'vehicle_models' AND engine = 'InnoDB';

SELECT CASE
         WHEN @innodb = 0 THEN 'PARADO: la tabla no es InnoDB. No se borra nada.'
         WHEN @faltan > 0 THEN CONCAT('PARADO: sin fila con el tamaño elegido: ', @cuales, '. No se borra nada.')
         ELSE 'Correcto'
       END AS comprobacion;

-- Filas que se van a borrar (el 21/12/2026 eran 28). Guarda esta salida:
-- con ella se puede rehacer cualquier fila.
SELECT id, brand AS marca, name AS modelo,
       categoria_actual AS se_borra, categoria_elegida AS se_queda
FROM filas_modelos WHERE borrar = 1 ORDER BY brand, name, id;

DELETE FROM vehicle_models
WHERE @faltan = 0 AND @innodb = 1
  AND id IN (SELECT id FROM filas_modelos WHERE borrar = 1);
SELECT ROW_COUNT() AS filas_borradas;

-- Resultado: lo que queda de los 23 modelos
SELECT vm.id, vm.brand AS marca, vm.name AS modelo, vc.name AS tamano
FROM vehicle_models vm
JOIN vehicle_categories vc ON vc.id = vm.category_id
WHERE vm.id IN (SELECT id FROM filas_modelos)
ORDER BY vm.brand, vm.name;

ROLLBACK;  -- cámbialo por COMMIT para aplicarlo
