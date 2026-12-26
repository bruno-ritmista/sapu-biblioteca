-- Checks library_from_title (library.sql) with made-up titles. Run it in the SQL Editor after changing the rules.
-- Reads only. No rows: all fine. Otherwise one row per title that gives something else than expected.
with expected (title, type, school, year, instruments) as (values
  ('Mangueira 2019 - Break Vento',                    'break',   'Mangueira',         2019, '{}'),
  ('Break Daumen (Império Serrano 1998)',             'break',   'Império Serrano',   1998, '{}'),
  ('Break Welle (Beija Flor 2015)',                   'break',   'Beija-Flor',        2015, '{}'),
  ('BREAK WELLE (BEIJA-FLOR 2015)',                   'break',   'Beija-Flor',        2015, '{}'),
  ('Sapu Show Sommerabend',                           'show',    'Sapucaiu no Samba', null, '{}'),
  ('Setlist Sommerfest',                              'setlist', null,                null, '{}'),
  ('Tijuca Caixa Solo 7',                             'show',    'Tijuca',            null, '{Caixa}'),
  ('Grande Rio 2017 - Desenhos Cuíca, Chocalho',      'desenho', 'Grande Rio',        2017, '{Chocalho,Cuíca}'),
  ('Grande Rio 2017 - Intro Agogô',                   'break',   'Grande Rio',        2017, '{Agogô}'),
  -- accents written as separate characters, as some computers do
  (normalize('Grande Rio 2017 - Intro Agogô', NFD),   'break',   'Grande Rio',        2017, '{Agogô}'),
  -- plurals, Portuguese and English
  ('Mangueira 2019 - Desenho Tamborins, Caixas',      'desenho', 'Mangueira',         2019, '{Tamborim,Caixa}'),
  ('Mangueira 2019 - Desenho Tamborims',              'desenho', 'Mangueira',         2019, '{Tamborim}'),
  ('Salgueiro 2016 - Desenho Timbais',                'desenho', 'Salgueiro',         2016, '{Timbal}'),
  ('Salgueiro 2016 - Desenho Timbals',                'desenho', 'Salgueiro',         2016, '{Timbal}'),
  ('Desenho Repiniques, Agogôs, Chocalhos, Cuícas',   'desenho', null,                null, '{Repinique,Agogô,Chocalho,Cuíca}'),
  ('Desenho Surdos 1as, 3as',                         'desenho', null,                null, '{Surdo 1a,Surdo 3a}'),
  -- after "+" or "with": only joins in
  ('Sapucaiu no Samba 2018   Break Blitz + Agogô',    'break',   'Sapucaiu no Samba', 2018, '{}'),
  ('Salgueiro 2016 - Break Regen with agogô',         'break',   'Salgueiro',         2016, '{}'),
  ('Salgueiro 2016 - Desenho Caixa + Agogô',          'desenho', 'Salgueiro',         2016, '{Caixa}'),
  -- surdos: with a number only that one, without a number all three
  ('Sapucaiu no Samba 2018 - Desenho surdo 3a',       'desenho', 'Sapucaiu no Samba', 2018, '{Surdo 3a}'),
  ('Mangueira 2019 - Desenho Surdo 1a, 2a',           'desenho', 'Mangueira',         2019, '{Surdo 1a,Surdo 2a}'),
  ('Grande Rio 2017 - Desenho Surdos',                'desenho', 'Grande Rio',        2017, '{Surdo 1a,Surdo 2a,Surdo 3a}'),
  -- after "@": the event, ignored
  ('Break Nebel 4 @ Testfest Dresden 2019',           'break',   null,                null, '{}'),
  ('Mocidade Show @ Mangueira Caixa Testfest 2019',   'show',    'Mocidade',          null, '{}'),
  -- a samba enredo gets no type: the maintainer sets it
  ('Salgueiro 2016 - Regenbogen',                     null,      'Salgueiro',         2016, '{}'),
  -- nothing in it, only part of a word, or unclear
  ('Probe Regentag',                                  null,      null,                null, '{}'),
  ('Breakdance, Showtime, Mangueirense 20234',        null,      null,                null, '{}'),
  ('Mangueira 2019 / Salgueiro 2016 - Break',         'break',   null,                null, '{}'),
  ('Unbekannte Schule 1890 - Break (.*+[',            'break',   null,                null, '{}'),
  ('',                                                null,      null,                null, '{}'),
  (null,                                              null,      null,                null, '{}')
)
select e.title, e.type as expected_type, t.type, e.school as expected_school, t.school,
  e.year as expected_year, t.year, e.instruments as expected_instruments, t.instruments
from expected e, library_from_title(e.title) t
where (e.type, e.school, e.year, e.instruments::text[]) is distinct from (t.type::text, t.school, t.year::int, t.instruments);
