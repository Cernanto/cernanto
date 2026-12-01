This folder is the plane's own working copy of the sources. The plane is the truth and this folder follows it:

- Before you change an agent that runs on the plane, take its source again from the plane with `cernanto source <id> --to .`, since the person may have changed it by hand since.
- Write a new agent's source here, at the path its id names, and deploy it from here.
- When you delete an agent from the plane, remove its source and its package from this folder too.
- An agent installed from the registry runs as it was published: read it and explain it, and tell the person that changing it starts with taking it as source.
