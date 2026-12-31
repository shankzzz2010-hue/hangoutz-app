-- Found by the founder's 500 questions (ADR-103). Changes three rows of ours, and removes nothing.
-- The address search had pinned the cathedral at its childcare centre in Jurong West. Address: the
-- cathedral's own; pin: Overture Maps.
update places set lat = 1.29236, lng = 103.85223, address = '11 St Andrew''s Road Singapore 178959',
    postal_code = '178959', area = 'Downtown Core', region = 'central'
 where slug = 'st-andrew-s-cathedral' and lng < 103.75;

-- NEWater Visitor Centre closed on 31 July 2024 (pub.gov.sg press release, 24 June 2024). The Coins and
-- Notes Museum left Pagoda Street in November 2014 (littledayout.com).
update places set status = 'closed'
 where status = 'active' and slug in ('newater-visitor-centre', 'singapore-coins-and-notes-museum');
