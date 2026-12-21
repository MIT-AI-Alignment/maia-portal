-- Every project is organizers only for now, private ones included. Member apps (exec only) is not listed as a project and keeps its setting.
update portal.projects set visibility = 'organizers' where visibility in ('members', 'private') and coalesce(tool, '') <> 'membership';
